"use client";

/**
 * CapsuleStage — the landing page's interactive 3D capsule.
 * Port of Asif's standalone "ক্যাপসুলের ভেতর থেকে রিপোর্ট" file:
 * the two-halves capsule engine (Three.js, npm package), the CSS
 * capsule fallback, the modal shell, SFX and the lab dock. The modal
 * holds the REAL scanner (ScanExperience compact) — not his sample
 * report. Wheel zoom is removed (the wheel must scroll the page);
 * zoom stays via pinch + the dock's zoom slider.
 *
 * Layering: the stage is a fixed background layer (z-index 1, like
 * the old #bg canvas) while closed; when the capsule opens it rises
 * above the scrolling sections (z-index 30, still below the site
 * header) so the modal is interactive. The scrolling sections have
 * pointer-events:none except on links/buttons/cards, so drags on the
 * empty background reach the stage — that is also why the landing's
 * body text is not selectable (see landing.css).
 */

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type * as THREE from "three";
import ScanExperience from "@/components/ScanExperience";

export type CapsuleStageHandle = {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
};

type ParamKey =
  | "dur"
  | "gap"
  | "spin"
  | "glow"
  | "dist"
  | "light"
  | "particles";
type Params = Record<ParamKey, number> & {
  color: string;
  auto: boolean;
  wire: boolean;
};

const DEFAULT_PARAMS: Params = {
  dur: 1.15,
  gap: 16,
  spin: 0.35,
  glow: 0.8,
  dist: 10,
  light: 40,
  particles: 260,
  color: "#14b8a6",
  auto: true,
  wire: false,
};

const SWATCHES = [
  "#14b8a6",
  "#38bdf8",
  "#a78bfa",
  "#fb7185",
  "#fbbf24",
  "#34d399",
  "#e879f9",
];

type EngineState = Params & {
  open: boolean;
  t: number;
  target: number;
  sound: boolean;
  gl: boolean;
};

type CapsuleEngine = {
  frame: (dt: number, time: number, e: number, flare: number) => void;
  color: (hex: string) => void;
  param: (key: string) => void;
  burst: (power?: number) => void;
  snapshot: () => void;
  resize: () => void;
  dispose: () => void;
};

type Controller = {
  setOpen: (v: boolean) => void;
  updateParam: (key: ParamKey | "auto" | "wire", value: number | boolean) => void;
  applyColor: (hex: string) => void;
  resetParams: () => void;
  randomParams: () => void;
  snapshot: () => void;
  toggleSound: () => void;
  resize: () => void;
  isOpen: () => boolean;
};

const stubController: Controller = {
  setOpen: () => {},
  updateParam: () => {},
  applyColor: () => {},
  resetParams: () => {},
  randomParams: () => {},
  snapshot: () => {},
  toggleSound: () => {},
  resize: () => {},
  isOpen: () => false,
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const TAU = Math.PI * 2;

const readSoundPref = () => {
  try {
    return localStorage.getItem("rx-sound") !== "off";
  } catch {
    return true;
  }
};

const paramsFromState = (st: EngineState): Params => ({
  dur: st.dur,
  gap: st.gap,
  spin: st.spin,
  glow: st.glow,
  dist: st.dist,
  light: st.light,
  particles: st.particles,
  color: st.color,
  auto: st.auto,
  wire: st.wire,
});

const CapsuleStage = forwardRef<CapsuleStageHandle, object>(
  function CapsuleStage(_props, ref) {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const modalRef = useRef<HTMLElement | null>(null);
    const closeBtnRef = useRef<HTMLButtonElement | null>(null);
    const coreGlowRef = useRef<HTMLDivElement | null>(null);
    const csTopRef = useRef<HTMLDivElement | null>(null);
    const csBotRef = useRef<HTMLDivElement | null>(null);
    const csSeamRef = useRef<HTMLDivElement | null>(null);
    const csCutTopRef = useRef<HTMLDivElement | null>(null);
    const csCutBotRef = useRef<HTMLDivElement | null>(null);

    const ctrlRef = useRef<Controller>(stubController);
    const lastTriggerRef = useRef<HTMLElement | null>(null);
    const toastTimerRef = useRef<number | null>(null);

    const [params, setParams] = useState<Params>(DEFAULT_PARAMS);
    const [renderMode, setRenderMode] = useState("CSS");
    const [soundOn, setSoundOn] = useState<boolean>(() => readSoundPref());
    const [isOpen, setIsOpen] = useState(false);
    const [isMobile, setIsMobile] = useState<boolean>(
      () =>
        typeof window !== "undefined" && window.innerWidth < 1024,
    );
    const [dockOpen, setDockOpen] = useState<boolean>(
      () =>
        typeof window !== "undefined" && window.innerWidth >= 1024,
    );
    const [heroInView, setHeroInView] = useState(true);
    const [toastMsg, setToastMsg] = useState<string | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        open: () => ctrlRef.current.setOpen(true),
        close: () => ctrlRef.current.setOpen(false),
        isOpen: () => ctrlRef.current.isOpen(),
      }),
      [],
    );

    const dockVisible = dockOpen && (heroInView || isOpen);
    const clusterVisible = heroInView || isOpen;
    const showLabToggle = !dockVisible && (heroInView || isOpen);

    useEffect(() => {
      const stage = stageRef.current;
      const canvas = canvasRef.current;
      const modal = modalRef.current;
      const closeBtn = closeBtnRef.current;
      const coreGlow = coreGlowRef.current;
      const csTop = csTopRef.current;
      const csBot = csBotRef.current;
      const csSeam = csSeamRef.current;
      const csCutTop = csCutTopRef.current;
      const csCutBot = csCutBotRef.current;
      if (
        !stage ||
        !canvas ||
        !modal ||
        !closeBtn ||
        !coreGlow ||
        !csTop ||
        !csBot ||
        !csSeam ||
        !csCutTop ||
        !csCutBot
      )
        return;
      const root = stage.closest(".landing") as HTMLElement | null;

      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const st: EngineState = {
        ...DEFAULT_PARAMS,
        open: false,
        t: 0,
        target: 0,
        sound: readSoundPref(),
        gl: false,
      };
      if (reduced) {
        st.spin = 0;
        st.auto = false;
        setParams((p) => ({ ...p, spin: 0, auto: false }));
      }

      let engine: CapsuleEngine | null = null;
      let failCount = 0;
      let burstQueued = 0;
      let modalFocused = false;

      /* ---------------- SFX (his file, verbatim in behaviour) ---------------- */
      const SFX = {
        ctx: null as AudioContext | null,
        master: null as GainNode | null,
        noise: null as AudioBuffer | null,
        lastTick: 0,
        ensure() {
          if (!this.ctx) {
            try {
              const AC =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext })
                  .webkitAudioContext;
              this.ctx = new AC();
              this.master = this.ctx.createGain();
              this.master.gain.value = st.sound ? 0.5 : 0;
              this.master.connect(this.ctx.destination);
              const n = this.ctx.sampleRate;
              this.noise = this.ctx.createBuffer(1, n, n);
              const d = this.noise.getChannelData(0);
              for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
            } catch {
              /* no audio — the capsule works silently */
            }
          }
          if (this.ctx && this.ctx.state === "suspended")
            void this.ctx.resume();
        },
        env(g: GainNode, t0: number, a: number, p: number, d: number) {
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(p, t0 + a);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
        },
        blip(
          f: number = 1400,
          dur: number = 0.05,
          vol: number = 0.06,
          delay: number = 0,
        ) {
          if (!this.ctx || !st.sound || !this.master) return;
          const t0 = this.ctx.currentTime + delay;
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = "sine";
          o.frequency.setValueAtTime(f, t0);
          this.env(g, t0, 0.008, vol, dur);
          o.connect(g);
          g.connect(this.master);
          o.start(t0);
          o.stop(t0 + dur + 0.1);
        },
        tick() {
          const n = performance.now();
          if (n - this.lastTick < 70) return;
          this.lastTick = n;
          this.blip(1500, 0.035, 0.045);
        },
        whoosh(up: boolean, dur: number = 0.55, delay: number = 0) {
          if (!this.ctx || !st.sound || !this.master || !this.noise) return;
          const t0 = this.ctx.currentTime + delay;
          const s = this.ctx.createBufferSource();
          s.buffer = this.noise;
          s.loop = true;
          const bp = this.ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.Q.value = 1.1;
          bp.frequency.setValueAtTime(up ? 220 : 2200, t0);
          bp.frequency.exponentialRampToValueAtTime(up ? 2600 : 200, t0 + dur);
          const g = this.ctx.createGain();
          this.env(g, t0, 0.06, 0.16, dur);
          s.connect(bp);
          bp.connect(g);
          g.connect(this.master);
          s.start(t0);
          s.stop(t0 + dur + 0.15);
        },
        pop(delay: number = 0) {
          if (!this.ctx || !st.sound || !this.master) return;
          const t0 = this.ctx.currentTime + delay;
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = "sine";
          o.frequency.setValueAtTime(340, t0);
          o.frequency.exponentialRampToValueAtTime(72, t0 + 0.16);
          this.env(g, t0, 0.006, 0.3, 0.2);
          o.connect(g);
          g.connect(this.master);
          o.start(t0);
          o.stop(t0 + 0.3);
        },
        chime(delay: number = 0) {
          [523.25, 659.25, 783.99].forEach((f, i) =>
            this.blip(f, 0.32, 0.055, delay + i * 0.09),
          );
        },
        mute(m: boolean) {
          if (this.master) this.master.gain.value = m ? 0 : 0.5;
        },
      };

      /* ---------------- toast ---------------- */
      const toast = (msg: string) => {
        setToastMsg(msg);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(
          () => setToastMsg(null),
          2200,
        );
      };

      /* ---------------- open / close ---------------- */
      const setOpen = (v: boolean) => {
        if (st.open === v) return;
        st.open = v;
        st.target = v ? 1 : 0;
        modal.setAttribute("aria-hidden", String(!v));
        setIsOpen(v);
        root?.classList.toggle("capsule-open", v);
        document.body.classList.toggle("capsule-locked", v);
        SFX.ensure();
        const d = Math.max(0.3, st.dur);
        if (v) {
          lastTriggerRef.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
          SFX.whoosh(true, Math.min(0.6, d * 0.55));
          SFX.pop(d * 0.12);
          SFX.chime(d * 0.7);
          burstQueued = 1;
        } else {
          SFX.whoosh(false, Math.min(0.6, d * 0.55));
          SFX.pop(d * 0.7);
          modalFocused = false;
        }
      };

      /* ---------------- modal placement ---------------- */
      const mc = { l: -1, t: -1, w: -1, h: -1, o: -1, r: -1 };
      const placeModal = (
        cx: number,
        top: number,
        w: number,
        h: number,
        op: number,
        radius: number,
      ) => {
        const l = cx - w / 2;
        if (
          Math.abs(l - mc.l) > 0.3 ||
          Math.abs(top - mc.t) > 0.3 ||
          Math.abs(w - mc.w) > 0.3 ||
          Math.abs(h - mc.h) > 0.3
        ) {
          mc.l = l;
          mc.t = top;
          mc.w = w;
          mc.h = h;
          modal.style.left = `${l.toFixed(1)}px`;
          modal.style.top = `${top.toFixed(1)}px`;
          modal.style.width = `${Math.max(0, w).toFixed(1)}px`;
          modal.style.height = `${Math.max(0, h).toFixed(1)}px`;
        }
        if (Math.abs(radius - mc.r) > 0.4) {
          mc.r = radius;
          modal.style.borderRadius = `${radius.toFixed(1)}px`;
        }
        if (Math.abs(op - mc.o) > 0.004) {
          mc.o = op;
          modal.style.opacity = op.toFixed(3);
          modal.style.visibility = op > 0.01 && h > 3 ? "visible" : "hidden";
          modal.style.pointerEvents = op > 0.95 ? "auto" : "none";
          if (op < 0.9) modal.setAttribute("inert", "");
          else modal.removeAttribute("inert");
          modal.style.filter = reduced
            ? "none"
            : `blur(${((1 - op) * 7).toFixed(2)}px)`;
        }
      };

      /* ---------------- orbit state ---------------- */
      const orbit = {
        az: 0.62,
        pol: 1.3,
        dist: st.dist,
        tAz: 0.62,
        tPol: 1.3,
        tDist: st.dist,
      };
      const isMobile = () => window.innerWidth < 1024;

      /* ---------------- param plumbing ---------------- */
      const applyColor = (hex: string) => {
        st.color = hex;
        setParams((p) => ({ ...p, color: hex }));
        root?.style.setProperty("--acc", hex);
        engine?.color(hex);
      };
      const updateParam = (
        key: ParamKey | "auto" | "wire",
        value: number | boolean,
      ) => {
        (st as unknown as Record<string, number | boolean>)[key] = value;
        setParams((p) => ({ ...p, [key]: value }));
        if (key === "wire") {
          root?.classList.toggle("wire", value as boolean);
          engine?.param("wire");
        } else if (key !== "auto") {
          engine?.param(key);
        }
        SFX.ensure();
        SFX.tick();
      };
      const syncDist = () => {
        st.dist = orbit.tDist;
        updateParam("dist", orbit.tDist);
      };
      const resetParams = () => {
        Object.assign(st, DEFAULT_PARAMS);
        if (reduced) {
          st.spin = 0;
          st.auto = false;
        }
        orbit.tDist = st.dist;
        orbit.tAz = 0.62;
        orbit.tPol = 1.3;
        setParams(paramsFromState(st));
        applyColor(st.color);
        engine?.param("all");
        SFX.ensure();
        SFX.blip(660, 0.09, 0.07);
        toast("↺ ডিফল্টে ফিরে গেছে");
      };
      const randomParams = () => {
        const hues = [
          "#14b8a6",
          "#38bdf8",
          "#a78bfa",
          "#fb7185",
          "#fbbf24",
          "#34d399",
          "#e879f9",
        ];
        const r = (a: number, b: number) => a + Math.random() * (b - a);
        st.dur = r(0.7, 1.8);
        st.gap = Math.round(r(8, 34));
        st.spin = r(0.15, 1.4);
        st.glow = r(0.4, 1.6);
        st.light = Math.round(r(0, 360));
        st.particles = Math.round(r(120, 560) / 10) * 10;
        orbit.tPol = r(0.85, 1.9);
        setParams(paramsFromState(st));
        applyColor(hues[Math.floor(Math.random() * hues.length)]);
        engine?.param("all");
        engine?.burst(0.6);
        SFX.ensure();
        SFX.blip(990, 0.07, 0.07);
        SFX.blip(1320, 0.07, 0.06, 0.08);
        toast("🎲 র‍্যান্ডম সেটআপ প্রয়োগ হয়েছে");
      };
      const snapshot = () => {
        if (engine) engine.snapshot();
        else toast("স্ন্যাপশটের জন্য 3D মোড প্রয়োজন");
      };
      const toggleSound = () => {
        st.sound = !st.sound;
        SFX.ensure();
        SFX.mute(!st.sound);
        try {
          localStorage.setItem("rx-sound", st.sound ? "on" : "off");
        } catch {
          /* private mode — the toggle still works for the session */
        }
        setSoundOn(st.sound);
        if (st.sound) SFX.blip(880, 0.08, 0.07);
      };

      /* ---------------- drag / pinch (stage handlers) ---------------- */
      let dragging = false;
      let dragMoved = false;
      let lastX = 0;
      let lastY = 0;
      let pinchDist = 0;
      const pointers = new Map<number, { x: number; y: number }>();

      const onPointerDown = (e: PointerEvent) => {
        if (st.open && (e.target as HTMLElement).closest("#modal")) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 1) {
          dragging = true;
          dragMoved = false;
          lastX = e.clientX;
          lastY = e.clientY;
          root?.classList.add("dragging");
        }
        if (pointers.size === 2) {
          const p = [...pointers.values()];
          pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        }
        try {
          stage.setPointerCapture(e.pointerId);
        } catch {
          /* already released */
        }
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size >= 2) {
          const p = [...pointers.values()];
          const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
          if (pinchDist > 0) {
            orbit.tDist = clamp(
              orbit.tDist * (pinchDist / Math.max(1, d)),
              6,
              14,
            );
            syncDist();
          }
          pinchDist = d;
          dragMoved = true;
          return;
        }
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
        orbit.tAz -= dx * 0.006;
        orbit.tPol = clamp(orbit.tPol - dy * 0.005, 0.66, 2.42);
        lastX = e.clientX;
        lastY = e.clientY;
      };
      const endPointer = (e: PointerEvent) => {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinchDist = 0;
        if (pointers.size === 0) {
          dragging = false;
          root?.classList.remove("dragging");
          window.setTimeout(() => {
            dragMoved = false;
          }, 0);
        }
      };
      stage.addEventListener("pointerdown", onPointerDown);
      stage.addEventListener("pointermove", onPointerMove);
      stage.addEventListener("pointerup", endPointer);
      stage.addEventListener("pointercancel", endPointer);
      // No wheel handler here: the wheel must scroll the page.
      // Zoom stays via pinch + the dock's zoom slider.

      /* CSS fallback: clicking a CSS half opens the capsule (the WebGL
         canvas raycast handles this in 3D mode; when GL is ready the
         halves are pointer-events:none, so this never double-fires). */
      const cssCap = stage.querySelector("#cssCapsule");
      const onCssCapClick = () => {
        if (!st.open && !dragMoved) setOpen(true);
      };
      cssCap?.addEventListener("click", onCssCapClick);

      /* ---------------- CSS capsule layout (baseline / fallback) ---------------- */
      const layoutCss = (e: number, time: number) => {
        const W = stage.clientWidth;
        const H = stage.clientHeight;
        const mob = isMobile();
        const k = H / (2 * Math.tan((22.5 * Math.PI) / 180));
        const per = k / clamp(st.dist, 6, 14);
        let cw = clamp(1.1 * per, 86, 168);
        let ch = cw * 2.045;
        const gap = st.gap;
        const margin = mob ? 14 : 26;
        const mh = clamp(H - ch - 2 * gap - 2 * margin, 110, 540);
        const total = mh + 2 * gap + ch;
        const fit = Math.min(1, (H - 10) / Math.max(1, total));
        cw *= fit;
        ch *= fit;
        const cx = mob ? W / 2 : lerp(W * 0.62, W / 2, e);
        const cy = mob ? lerp(H * 0.58, H / 2, e) : H / 2;
        const bob = reduced ? 0 : Math.sin(time * 0.9) * 9 * (1 - e * 0.7);
        const off = lerp(ch / 4, mh / 2 + gap + ch / 4, e);
        const roll = -31 * Math.max(0, 1 - e * 3.2);
        const halfH = ch / 2;

        csTop.style.width = `${cw.toFixed(1)}px`;
        csBot.style.width = `${cw.toFixed(1)}px`;
        csTop.style.height = `${halfH.toFixed(1)}px`;
        csBot.style.height = `${halfH.toFixed(1)}px`;
        csTop.style.borderRadius = `${cw / 2}px ${cw / 2}px 4px 4px`;
        csBot.style.borderRadius = `4px 4px ${cw / 2}px ${cw / 2}px`;
        csTop.style.left = `${(cx - cw / 2).toFixed(1)}px`;
        csBot.style.left = `${(cx - cw / 2).toFixed(1)}px`;
        csTop.style.top = `${(cy + bob - off - halfH).toFixed(1)}px`;
        csBot.style.top = `${(cy + bob + off).toFixed(1)}px`;
        csTop.style.transformOrigin = "50% 100%";
        csBot.style.transformOrigin = "50% 0%";
        const breathe =
          st.spin > 0 && !reduced
            ? 1 - Math.abs(Math.sin(time * st.spin * 0.5)) * 0.05
            : 1;
        csTop.style.transform = `rotate(${roll.toFixed(2)}deg) scaleX(${breathe.toFixed(3)})`;
        csBot.style.transform = `rotate(${roll.toFixed(2)}deg) scaleX(${breathe.toFixed(3)})`;
        csTop.style.pointerEvents = e < 0.5 ? "auto" : "none";
        csBot.style.pointerEvents = e < 0.5 ? "auto" : "none";
        csCutTop.style.opacity = clamp(e * 1.5, 0, 1).toFixed(3);
        csCutBot.style.opacity = clamp(e * 1.5, 0, 1).toFixed(3);

        const glowK = Math.min(1.8, st.glow / 0.8);
        csSeam.style.width = `${(cw + 14).toFixed(1)}px`;
        csSeam.style.left = `${(cx - (cw + 14) / 2).toFixed(1)}px`;
        csSeam.style.top = `${(cy + bob - 2.5).toFixed(1)}px`;
        const flare = Math.sin(Math.PI * Math.min(1, st.t * 1.4));
        csSeam.style.opacity = clamp(
          (1 - e) * (0.75 + 0.25 * Math.sin(time * 3)) + flare * 0.9,
          0,
          1,
        ).toFixed(3);
        csSeam.style.boxShadow = `0 0 ${((10 + flare * 26) * glowK).toFixed(1)}px var(--acc), 0 0 ${((4 + flare * 10) * glowK).toFixed(1)}px #fff`;
        document.documentElement.style.setProperty(
          "--hx",
          `${(28 + Math.sin(orbit.az) * 16 + (st.light / 360) * 10).toFixed(1)}%`,
        );

        const h = Math.max(0, 2 * off - 2 * gap);
        placeModal(
          cx,
          cy + bob - h / 2,
          lerp(cw * 0.94, Math.min(680, W - 24), e),
          h,
          clamp((e - 0.12) / 0.42, 0, 1),
          lerp(26, 20, e),
        );
        coreGlow.style.opacity = (
          Math.max(0, 1 - e * 2.2) * Math.min(1.5, glowK)
        ).toFixed(3);
      };

      /* ---------------- 3D engine (his buildEngine, npm three) ---------------- */
      const buildEngine = (
        THREE: typeof import("three"),
      ): CapsuleEngine | null => {
        const R = 0.55;
        const LEN = 1.15;
        const HALF_H = LEN / 2 + R;
        let renderer: THREE.WebGLRenderer;
        try {
          renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: false,
            powerPreference: "high-performance",
          });
        } catch {
          return null;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        renderer.setSize(stage.clientWidth, stage.clientHeight, false);
        renderer.setClearColor(0x070b14, 1);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        if ("outputColorSpace" in renderer)
          renderer.outputColorSpace = THREE.SRGBColorSpace;

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x070b14, 0.026);
        const camera = new THREE.PerspectiveCamera(
          45,
          stage.clientWidth / Math.max(1, stage.clientHeight),
          0.1,
          100,
        );
        camera.up.set(0, 1, 0);

        /* baked environment */
        try {
          const c = document.createElement("canvas");
          c.width = 512;
          c.height = 256;
          const x = c.getContext("2d");
          if (x) {
            const g = x.createLinearGradient(0, 0, 0, 256);
            g.addColorStop(0, "#1b2b46");
            g.addColorStop(0.45, "#0d1526");
            g.addColorStop(1, "#05080f");
            x.fillStyle = g;
            x.fillRect(0, 0, 512, 256);
            const band = x.createLinearGradient(0, 40, 0, 96);
            band.addColorStop(0, "rgba(255,255,255,0)");
            band.addColorStop(0.5, "rgba(255,255,255,.95)");
            band.addColorStop(1, "rgba(255,255,255,0)");
            x.fillStyle = band;
            x.fillRect(0, 40, 512, 56);
            const blob = (
              cx: number,
              cy: number,
              r: number,
              col: string,
            ) => {
              const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
              rg.addColorStop(0, col);
              rg.addColorStop(1, "rgba(0,0,0,0)");
              x.fillStyle = rg;
              x.fillRect(cx - r, cy - r, r * 2, r * 2);
            };
            blob(110, 150, 120, "rgba(20,184,166,.75)");
            blob(390, 120, 130, "rgba(124,92,255,.6)");
            blob(260, 220, 110, "rgba(56,189,248,.45)");
            const tex = new THREE.CanvasTexture(c);
            tex.mapping = THREE.EquirectangularReflectionMapping;
            if ("colorSpace" in tex) tex.colorSpace = THREE.SRGBColorSpace;
            scene.environment = tex;
          }
        } catch {
          /* no environment map — lights alone still read */
        }

        /* lights */
        scene.add(new THREE.AmbientLight(0xbfd4ff, 0.5));
        const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
        scene.add(keyLight);
        const rim = new THREE.DirectionalLight(0x7dd3fc, 1.0);
        rim.position.set(-4, 2, -3);
        scene.add(rim);
        const ACC = new THREE.Color(st.color);
        const fill = new THREE.PointLight(ACC.clone(), 26, 0, 2);
        fill.position.set(-4, -2, 3.5);
        scene.add(fill);
        const inner = new THREE.PointLight(ACC.clone(), 0, 9, 2);
        scene.add(inner);
        const placeKey = (deg: number) => {
          const a = (deg * Math.PI) / 180;
          keyLight.position.set(
            Math.cos(a) * 5.5,
            5,
            Math.sin(a) * 5.5,
          );
        };
        placeKey(st.light);

        /* glow texture */
        const glowTex = (() => {
          const c = document.createElement("canvas");
          c.width = 256;
          c.height = 256;
          const x = c.getContext("2d");
          if (!x) return null;
          const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
          g.addColorStop(0, "rgba(255,255,255,1)");
          g.addColorStop(0.28, "rgba(255,255,255,.55)");
          g.addColorStop(1, "rgba(255,255,255,0)");
          x.fillStyle = g;
          x.fillRect(0, 0, 256, 256);
          return new THREE.CanvasTexture(c);
        })();

        /* ---- the landing-page capsule, as two rigid empty halves ---- */
        const shellTop = new THREE.MeshPhysicalMaterial({
          color: ACC.clone(),
          roughness: 0.22,
          metalness: 0.05,
          clearcoat: 1,
          clearcoatRoughness: 0.15,
          envMapIntensity: 0.9,
        });
        const shellBot = new THREE.MeshPhysicalMaterial({
          color: 0xf2f5fa,
          roughness: 0.22,
          metalness: 0.05,
          clearcoat: 1,
          clearcoatRoughness: 0.15,
          envMapIntensity: 0.8,
        });
        const lipMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.34,
          metalness: 0.02,
        });
        const wallMat = new THREE.MeshStandardMaterial({
          color: 0xdfe7f2,
          roughness: 0.5,
          side: THREE.DoubleSide,
        });
        const cavMat = new THREE.MeshStandardMaterial({
          color: 0x0a1424,
          roughness: 0.65,
          emissive: ACC.clone(),
          emissiveIntensity: 0.15,
          side: THREE.DoubleSide,
        });

        const hemiGeo = new THREE.SphereGeometry(
          R,
          48,
          20,
          0,
          TAU,
          0,
          Math.PI / 2,
        );
        const hemiGeoB = new THREE.SphereGeometry(
          R,
          48,
          20,
          0,
          TAU,
          Math.PI / 2,
          Math.PI / 2,
        );
        const cylGeo = new THREE.CylinderGeometry(R, R, LEN / 2, 48, 1, true);
        const lipGeo = new THREE.TorusGeometry(R + 0.002, 0.016, 12, 48);
        const wallGeo = new THREE.RingGeometry(0.47, R, 48);
        const cavGeo = new THREE.CircleGeometry(0.472, 48);

        const assembly = new THREE.Group();
        scene.add(assembly);
        const makeHalf = (sign: 1 | -1) => {
          const g = new THREE.Group();
          const shell = sign > 0 ? shellTop : shellBot;
          const hemi = new THREE.Mesh(sign > 0 ? hemiGeo : hemiGeoB, shell);
          hemi.position.y = sign * (LEN / 2);
          g.add(hemi);
          const cyl = new THREE.Mesh(cylGeo, shell);
          cyl.position.y = sign * (LEN / 4);
          g.add(cyl);
          const lip = new THREE.Mesh(lipGeo, lipMat);
          lip.rotation.x = Math.PI / 2;
          lip.position.y = sign * 0.008;
          g.add(lip);
          const wall = new THREE.Mesh(wallGeo, wallMat);
          wall.rotation.x = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
          wall.position.y = sign * 0.001;
          g.add(wall);
          const cav = new THREE.Mesh(cavGeo, cavMat);
          cav.rotation.x = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
          cav.position.y = sign * 0.04;
          g.add(cav);
          assembly.add(g);
          return { group: g, pick: [hemi, cyl] as THREE.Mesh[] };
        };
        const top = makeHalf(1);
        const bot = makeHalf(-1);
        const pickables = top.pick.concat(bot.pick);

        /* energy seam */
        const seamMat = new THREE.MeshStandardMaterial({
          color: 0x0b1220,
          emissive: ACC.clone(),
          emissiveIntensity: 1.4,
          transparent: true,
          opacity: 1,
        });
        const seam = new THREE.Mesh(
          new THREE.TorusGeometry(R + 0.014, 0.026, 14, 48),
          seamMat,
        );
        seam.rotation.x = Math.PI / 2;
        assembly.add(seam);
        const seamGlow = glowTex
          ? new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: glowTex,
                color: ACC.clone(),
                transparent: true,
                opacity: 0.4,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              }),
            )
          : null;
        if (seamGlow) {
          seamGlow.scale.setScalar(2);
          assembly.add(seamGlow);
        }

        /* atmosphere */
        const halo = glowTex
          ? new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: glowTex,
                color: ACC.clone(),
                transparent: true,
                opacity: 0.13,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              }),
            )
          : null;
        if (halo) {
          halo.position.set(0, 0, -2);
          halo.scale.setScalar(6.5);
          scene.add(halo);
        }
        const auroras: THREE.Sprite[] = [];
        (
          [
            [0x14b8a6, -5.5, 2.5, 15, 0.12],
            [0x7c5cff, 5.5, -2.5, 13, 0.1],
          ] as const
        ).forEach((a) => {
          if (!glowTex) return;
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: a[0],
              transparent: true,
              opacity: a[4],
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          );
          sp.position.set(a[1], a[2], -7);
          sp.scale.setScalar(a[3]);
          scene.add(sp);
          auroras.push(sp);
        });

        /* landing-page satellites */
        const sats: {
          m: THREE.Mesh;
          r: number;
          w: number;
          ph: number;
        }[] = [];
        (
          [
            [
              new THREE.CylinderGeometry(0.16, 0.16, 0.07, 24),
              0xf2f5fa,
              1.55,
              0.7,
              0,
            ],
            [
              new THREE.SphereGeometry(0.09, 16, 16),
              0x38bdf8,
              1.85,
              -0.5,
              2.1,
            ],
            [
              new THREE.SphereGeometry(0.07, 16, 16),
              0xfbbf24,
              1.35,
              0.9,
              4.2,
            ],
          ] as const
        ).forEach((d) => {
          const m = new THREE.Mesh(
            d[0],
            new THREE.MeshStandardMaterial({
              color: d[1],
              roughness: 0.4,
              metalness: 0.05,
            }),
          );
          assembly.add(m);
          sats.push({ m, r: d[2], w: d[3], ph: d[4] });
        });

        /* dust */
        const DMAX = 600;
        const dPos = new Float32Array(DMAX * 3);
        const dSpd = new Float32Array(DMAX);
        for (let i = 0; i < DMAX; i++) {
          dPos[i * 3] = (Math.random() - 0.5) * 18;
          dPos[i * 3 + 1] = (Math.random() - 0.5) * 12;
          dPos[i * 3 + 2] = -4 + Math.random() * 7;
          dSpd[i] = 0.08 + Math.random() * 0.3;
        }
        const dGeo = new THREE.BufferGeometry();
        dGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
        dGeo.setDrawRange(0, st.particles);
        const dMat = new THREE.PointsMaterial({
          color: 0x6ee7d8,
          size: 0.045,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const dust = new THREE.Points(dGeo, dMat);
        scene.add(dust);

        /* burst pool */
        const BMAX = 140;
        const bPos = new Float32Array(BMAX * 3);
        const bCol = new Float32Array(BMAX * 3);
        const bVel = new Float32Array(BMAX * 3);
        const bLife = new Float32Array(BMAX);
        const bGeo = new THREE.BufferGeometry();
        bGeo.setAttribute("position", new THREE.BufferAttribute(bPos, 3));
        bGeo.setAttribute("color", new THREE.BufferAttribute(bCol, 3));
        scene.add(
          new THREE.Points(
            bGeo,
            new THREE.PointsMaterial({
              size: 0.1,
              vertexColors: true,
              transparent: true,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          ),
        );
        const bBase = ACC.clone().lerp(new THREE.Color(0xffffff), 0.4);
        const burst = (power: number = 1) => {
          if (reduced) return;
          for (let i = 0; i < BMAX; i++) {
            bPos[i * 3] =
              assembly.position.x + (Math.random() - 0.5) * 0.3;
            bPos[i * 3 + 1] = (Math.random() - 0.5) * 0.15;
            bPos[i * 3 + 2] = (Math.random() - 0.5) * 0.3;
            const th = Math.random() * TAU;
            const ph = Math.acos(2 * Math.random() - 1);
            const sp = (1.6 + Math.random() * 3.4) * power;
            bVel[i * 3] = Math.sin(ph) * Math.cos(th) * sp;
            bVel[i * 3 + 1] = Math.cos(ph) * sp * 1.25;
            bVel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * sp * 0.7;
            bLife[i] = 0.75 + Math.random() * 0.45;
          }
          bGeo.attributes.position.needsUpdate = true;
        };

        /* pick */
        const ray = new THREE.Raycaster();
        const ptr = new THREE.Vector2();
        canvas.addEventListener("click", (e) => {
          if (st.open || dragMoved) return;
          const r = canvas.getBoundingClientRect();
          ptr.set(
            ((e.clientX - r.left) / r.width) * 2 - 1,
            -((e.clientY - r.top) / r.height) * 2 + 1,
          );
          ray.setFromCamera(ptr, camera);
          if (ray.intersectObjects(pickables, false).length) setOpen(true);
        });
        canvas.addEventListener("pointermove", (e) => {
          if (st.open || dragging) {
            canvas.classList.remove("hot");
            return;
          }
          const r = canvas.getBoundingClientRect();
          ptr.set(
            ((e.clientX - r.left) / r.width) * 2 - 1,
            -((e.clientY - r.top) / r.height) * 2 + 1,
          );
          ray.setFromCamera(ptr, camera);
          canvas.classList.toggle(
            "hot",
            ray.intersectObjects(pickables, false).length > 0,
          );
        });
        canvas.addEventListener("pointerleave", () => {
          canvas.classList.remove("hot");
        });

        /* params */
        const setColor = (hex: string) => {
          ACC.set(hex);
          shellTop.color.copy(ACC);
          cavMat.emissive.copy(ACC);
          seamMat.emissive.copy(ACC);
          fill.color.copy(ACC);
          inner.color.copy(ACC);
          if (seamGlow) seamGlow.material.color.copy(ACC);
          if (halo) halo.material.color.copy(ACC);
          if (auroras[0]) auroras[0].material.color.copy(ACC);
          dMat.color.copy(ACC).lerp(new THREE.Color(0xffffff), 0.55);
          bBase.copy(ACC).lerp(new THREE.Color(0xffffff), 0.4);
        };
        const param = (key: string) => {
          if (key === "particles" || key === "all")
            dGeo.setDrawRange(0, Math.round(st.particles));
          if (key === "light" || key === "all") placeKey(st.light);
          if (key === "wire" || key === "all") {
            shellTop.wireframe = shellBot.wireframe = st.wire;
            lipMat.wireframe = wallMat.wireframe = cavMat.wireframe =
              st.wire;
          }
          if (key === "dist" || key === "all") orbit.tDist = st.dist;
        };
        const snapshot = () => {
          renderer.render(scene, camera);
          canvas.toBlob((b) => {
            if (!b) {
              toast("স্ন্যাপশট ব্যর্থ হয়েছে");
              return;
            }
            const a = document.createElement("a");
            a.download = "rxsentinel-capsule.png";
            a.href = URL.createObjectURL(b);
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
            toast("📸 স্ন্যাপশট সেভ হয়েছে");
            SFX.blip(1760, 0.06, 0.07);
          }, "image/png");
        };
        const resize = () => {
          const W = stage.clientWidth;
          const H = Math.max(1, stage.clientHeight);
          camera.aspect = W / H;
          camera.updateProjectionMatrix();
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
          renderer.setSize(W, H, false);
        };

        const pT = new THREE.Vector3();
        const pB = new THREE.Vector3();
        let idle = 0;
        let firstFrame = true;

        const frame = (
          dt: number,
          time: number,
          e: number,
          flare: number,
        ) => {
          const W = stage.clientWidth;
          const H = Math.max(1, stage.clientHeight);
          const mob = isMobile();

          /* damped orbit */
          if (st.auto && !reduced && !dragging) orbit.tAz += dt * 0.12;
          const ok = 1 - Math.exp(-7 * dt);
          orbit.az = lerp(orbit.az, orbit.tAz, ok);
          orbit.pol = lerp(orbit.pol, orbit.tPol, ok);
          orbit.dist = lerp(orbit.dist, orbit.tDist, ok);
          const sp = Math.sin(orbit.pol);
          const cp = Math.cos(orbit.pol);
          camera.position.set(
            orbit.dist * sp * Math.sin(orbit.az),
            orbit.dist * cp,
            orbit.dist * sp * Math.cos(orbit.az),
          );
          camera.lookAt(0, 0, 0);

          /* pose: tilted when closed → upright when open */
          idle += dt * st.spin * (reduced ? 0 : 1);
          assembly.rotation.set(
            0.18 * Math.max(0, 1 - e * 3.2),
            idle,
            -0.55 * Math.max(0, 1 - e * 3.2),
          );
          assembly.position.set(
            mob ? 0 : lerp(1.3, 0, e),
            mob ? lerp(-0.45, 0, e) : 0,
            0,
          );

          /* exact perspective sizing */
          const k = H / (2 * Math.tan((camera.fov * Math.PI) / 360));
          const halfPx =
            (k * HALF_H * sp) / Math.max(2, orbit.dist - HALF_H * cp);
          const gap = st.gap;
          const margin = mob ? 14 : 26;
          const targetH = clamp(
            H - 2 * halfPx - 2 * gap - 2 * margin,
            110,
            540,
          );
          const T = targetH / 2 + gap;
          const dTarget =
            (T * orbit.dist) / Math.max(1, k * sp + T * cp);
          const total = targetH + 2 * gap + 2 * halfPx;
          const fit = Math.min(1, (H - 10) / Math.max(1, total));
          assembly.scale.setScalar(fit);

          const d = e * dTarget;
          top.group.position.y = d;
          bot.group.position.y = -d;
          assembly.updateMatrixWorld(true);

          /* modal from the real projected cut planes */
          pT.set(0, d, 0).applyMatrix4(assembly.matrixWorld).project(camera);
          pB.set(0, -d, 0).applyMatrix4(assembly.matrixWorld).project(camera);
          const yT = ((1 - pT.y) * H) / 2;
          const yB = ((1 - pB.y) * H) / 2;
          const cx = (((pT.x + pB.x) / 2 + 1) * W) / 2;
          const h = Math.max(0, yB - yT - 2 * gap);
          const capW = (2 * R * k * fit) / Math.max(2, orbit.dist);
          placeModal(
            cx,
            yT + gap,
            lerp(capW * 0.94, Math.min(680, W - 24), e),
            h,
            clamp((e - 0.12) / 0.42, 0, 1),
            lerp(26, 20, e),
          );

          /* glow + seam */
          const gk = Math.min(1.8, st.glow / 0.8);
          seamMat.opacity = clamp(1 - e * 1.5, 0, 1);
          seamMat.emissiveIntensity = 1.4 + flare * 7 * gk;
          if (seamGlow) {
            seamGlow.material.opacity =
              (0.3 + flare * 0.6) * Math.min(1.6, gk) * clamp(1 - e * 0.7, 0, 1);
            seamGlow.scale.setScalar(1.7 + flare * 3.2);
          }
          cavMat.emissiveIntensity = 0.15 + e * 0.5 * gk;
          inner.intensity = flare * 55 * gk + e * 5;
          inner.position.copy(assembly.position);
          if (halo) {
            halo.material.opacity = (0.11 + flare * 0.15) * Math.min(1.8, gk);
            halo.scale.setScalar(lerp(6.5, 9, e));
            halo.position.set(assembly.position.x, assembly.position.y, -2);
          }
          auroras.forEach((a, i) => {
            a.material.opacity = (i ? 0.1 : 0.12) * Math.min(1.8, gk);
          });
          coreGlow.style.opacity = (
            Math.max(0, 1 - e * 2.2) * Math.min(1.5, gk)
          ).toFixed(3);
          document.documentElement.style.setProperty(
            "--hx",
            `${(30 + Math.sin(orbit.az) * 18).toFixed(1)}%`,
          );

          /* satellites */
          const rad = lerp(1, 2.1, e);
          for (let i = 0; i < sats.length; i++) {
            const s = sats[i];
            const a = time * s.w * (0.4 + st.spin * 0.8) + s.ph;
            s.m.position.set(
              Math.cos(a) * s.r * rad,
              Math.sin(a * 0.7 + s.ph) * 0.5 * rad,
              Math.sin(a) * s.r * rad * 0.8,
            );
            s.m.rotation.x = a * 1.3;
            s.m.rotation.z = a * 0.7;
          }

          /* dust */
          if (!reduced) {
            const n = Math.round(st.particles);
            for (let i = 0; i < n; i++) {
              dPos[i * 3 + 1] += dSpd[i] * dt;
              if (dPos[i * 3 + 1] > 6) dPos[i * 3 + 1] = -6;
            }
            dGeo.attributes.position.needsUpdate = true;
            dust.rotation.y += dt * 0.015;
          }
          /* burst */
          let any = false;
          for (let i = 0; i < BMAX; i++) {
            if (bLife[i] <= 0) {
              bCol[i * 3] = bCol[i * 3 + 1] = bCol[i * 3 + 2] = 0;
              continue;
            }
            any = true;
            bLife[i] -= dt / 1.15;
            const dr = 1 - 1.9 * dt;
            bVel[i * 3] *= dr;
            bVel[i * 3 + 1] *= dr;
            bVel[i * 3 + 2] *= dr;
            bPos[i * 3] += bVel[i * 3] * dt;
            bPos[i * 3 + 1] += bVel[i * 3 + 1] * dt;
            bPos[i * 3 + 2] += bVel[i * 3 + 2] * dt;
            const f = Math.max(0, bLife[i]);
            const ff = f * f;
            bCol[i * 3] = bBase.r * ff;
            bCol[i * 3 + 1] = bBase.g * ff;
            bCol[i * 3 + 2] = bBase.b * ff;
          }
          if (any) {
            bGeo.attributes.position.needsUpdate = true;
            bGeo.attributes.color.needsUpdate = true;
          }

          renderer.render(scene, camera);
          if (firstFrame) {
            firstFrame = false;
            root?.classList.add("gl-ready");
            setRenderMode("3D");
          }
        };

        canvas.addEventListener("webglcontextlost", (ev) => {
          ev.preventDefault();
          engine = null;
          st.gl = false;
          root?.classList.remove("gl-ready");
          setRenderMode("CSS");
        });

        setColor(st.color);
        param("all");
        resize();
        return {
          frame,
          color: setColor,
          param,
          burst,
          snapshot,
          resize,
          dispose: () => renderer.dispose(),
        };
      };

      /* ---------------- boot (npm three, not a CDN) ---------------- */
      const loadThree = async () => {
        try {
          const THREE = await import("three");
          const eng = buildEngine(THREE);
          if (eng) {
            engine = eng;
            st.gl = true;
          } else {
            setRenderMode("CSS");
          }
        } catch {
          setRenderMode("CSS");
        }
      };
      void loadThree();

      /* ---------------- master loop ---------------- */
      let last = performance.now();
      let prevT = 0;
      let raf = 0;
      let lastW = -1;
      let lastH = -1;
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        const time = now / 1000;

        if (st.t !== st.target) {
          const step = dt / Math.max(0.25, st.dur);
          st.t = clamp(st.t + Math.sign(st.target - st.t) * step, 0, 1);
          if (Math.abs(st.t - st.target) < 0.001) st.t = st.target;
        }
        const e = easeIO(st.t);
        const flare = Math.sin(Math.PI * Math.min(1, st.t * 1.4));

        if (engine) {
          try {
            // The dock slide changes the stage size continuously —
            // follow it instead of resizing once to the final size.
            const w = stage.clientWidth;
            const h = stage.clientHeight;
            if (w !== lastW || h !== lastH) {
              lastW = w;
              lastH = h;
              engine.resize();
            }
            engine.frame(dt, time, e, flare);
            failCount = 0;
          } catch {
            failCount++;
            if (failCount > 2) {
              engine = null;
              st.gl = false;
              root?.classList.remove("gl-ready");
              setRenderMode("CSS");
            }
          }
        } else {
          layoutCss(e, time);
        }

        if (st.open && e > 0.92 && !modalFocused) {
          modalFocused = true;
          closeBtn.focus({ preventScroll: true });
        }
        if (!st.open && e < 0.06 && modal.contains(document.activeElement)) {
          const trg = lastTriggerRef.current;
          if (trg) trg.focus({ preventScroll: true });
        }

        if (burstQueued) {
          burstQueued = 0;
          engine?.burst(1);
        }
        if (prevT > 0.12 && st.t <= 0.12 && st.target === 0 && engine)
          engine.burst(0.55);
        prevT = st.t;
      };
      layoutCss(0, 0);
      raf = requestAnimationFrame(loop);

      /* ---------------- listeners ---------------- */
      const onResize = () => {
        setIsMobile(window.innerWidth < 1024);
        engine?.resize();
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" && st.open) setOpen(false);
      };
      window.addEventListener("resize", onResize);
      window.addEventListener("keydown", onKeyDown);
      if (document.fonts?.ready)
        void document.fonts.ready.then(() => engine?.resize());

      /* hero in view → dock + cluster stay; past the hero they hide */
      const heroEl = document.querySelector(".landing section[data-scene]");
      let heroIO: IntersectionObserver | null = null;
      if (heroEl) {
        heroIO = new IntersectionObserver(
          (entries) => {
            for (const en of entries) setHeroInView(en.isIntersecting);
          },
          { threshold: 0.15 },
        );
        heroIO.observe(heroEl);
      }

      /* ---------------- controller (JSX talks to the effect) ---------------- */
      ctrlRef.current = {
        setOpen,
        updateParam,
        applyColor,
        resetParams,
        randomParams,
        snapshot,
        toggleSound,
        resize: () => engine?.resize(),
        isOpen: () => st.open,
      };

      /* modal starts closed + inert */
      modal.setAttribute("aria-hidden", "true");
      modal.setAttribute("inert", "");

      return () => {
        cancelAnimationFrame(raf);
        heroIO?.disconnect();
        window.removeEventListener("resize", onResize);
        window.removeEventListener("keydown", onKeyDown);
        stage.removeEventListener("pointerdown", onPointerDown);
        stage.removeEventListener("pointermove", onPointerMove);
        stage.removeEventListener("pointerup", endPointer);
        stage.removeEventListener("pointercancel", endPointer);
        cssCap?.removeEventListener("click", onCssCapClick);
        document.body.classList.remove("capsule-locked");
        root?.classList.remove(
          "capsule-open",
          "gl-ready",
          "wire",
          "dragging",
        );
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        engine?.dispose();
        ctrlRef.current = stubController;
      };
      // Mount-once: the engine, observers and listeners are set up once.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
      <>
        <div
          id="stage"
          ref={stageRef}
          className={isOpen ? "open" : undefined}
          style={{
            right: dockVisible && !isMobile ? 300 : 0,
            bottom: dockVisible && isMobile ? 118 : 0,
          }}
        >
          <canvas id="bg" ref={canvasRef} aria-hidden="true" />

          <div id="cssCapsule">
            <div className="cs-half cs-top" ref={csTopRef}>
              <div className="cs-cut" ref={csCutTopRef} />
            </div>
            <div className="cs-half cs-bot" ref={csBotRef}>
              <div className="cs-cut" ref={csCutBotRef} />
            </div>
            <div id="csSeam" ref={csSeamRef} aria-hidden="true" />
          </div>

          <section
            id="modal"
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mTitle"
            tabIndex={-1}
          >
            <div id="coreGlow" ref={coreGlowRef} aria-hidden="true" />

            <div className="m-head">
              <div>
                <div className="m-kicker">RxSentinel · স্ক্যান</div>
                <h2 id="mTitle">💊 স্ক্যান করুন</h2>
                <div className="m-meta">
                  প্রেসক্রিপশন বা ওষুধের প্যাকেটের ছবি দিন — একসাথে
                  একাধিক ছবিও চলবে
                </div>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                className="p-close"
                aria-label="ক্যাপসুল বন্ধ করুন"
                onClick={() => ctrlRef.current.setOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="m-scroll">
              <ScanExperience compact />
            </div>

            <div className="m-foot">
              <button
                type="button"
                className="btn solid"
                onClick={() => ctrlRef.current.setOpen(false)}
              >
                💊 ক্যাপসুল বন্ধ করুন
              </button>
            </div>
          </section>
        </div>

        <div id="grain" aria-hidden="true" />
        <div id="vignette" aria-hidden="true" />

        {/* sound + state cluster, top-right of the stage */}
        <div
          className={`stage-cluster${clusterVisible ? "" : " cluster-hidden"}${dockVisible && !isMobile ? " with-dock" : ""}`}
        >
          <span id="stateChip" className={isOpen ? "open" : undefined}>
            <span className="dot" />
            <span className="txt">
              {isOpen ? "ক্যাপসুল খোলা — স্ক্যানার ভেতরে" : "ক্যাপসুল বন্ধ আছে"}
            </span>
          </span>
          <button
            id="soundBtn"
            type="button"
            className={`hbtn${soundOn ? "" : " muted"}`}
            aria-pressed={soundOn}
            title={
              soundOn
                ? "শব্দ চালু আছে — বন্ধ করতে ক্লিক করুন"
                : "শব্দ বন্ধ — চালু করতে ক্লিক করুন"
            }
            onClick={() => ctrlRef.current.toggleSound()}
          >
            <span className="on">🔊</span>
            <span className="off">🔇</span>
            <span className="txt">শব্দ</span>
          </button>
        </div>

        {/* lab control dock */}
        <aside
          id="controls"
          aria-label="ল্যাব কন্ট্রোল"
          className={dockVisible ? undefined : "dock-hidden"}
        >
          <div className="ctl-head">
            🎛️ ল্যাব কন্ট্রোল <span id="renderMode">{renderMode}</span>
            <button
              type="button"
              className="ctl-close"
              aria-label="ডক বন্ধ করুন"
              onClick={() => setDockOpen(false)}
            >
              ✕
            </button>
          </div>
          <div className="ctl-scroll">
            <div className="ctl">
              <label className="lbl" htmlFor="cSpeed">
                খোলার সময় <output>{params.dur.toFixed(2)}s</output>
              </label>
              <input
                type="range"
                id="cSpeed"
                min={0.5}
                max={2.4}
                step={0.05}
                value={params.dur}
                onChange={(e) =>
                  ctrlRef.current.updateParam("dur", parseFloat(e.target.value))
                }
              />
            </div>
            <div className="ctl">
              <label className="lbl" htmlFor="cGap">
                ঢাকনার ফাঁক <output>{Math.round(params.gap)}px</output>
              </label>
              <input
                type="range"
                id="cGap"
                min={4}
                max={40}
                step={1}
                value={params.gap}
                onChange={(e) =>
                  ctrlRef.current.updateParam("gap", parseFloat(e.target.value))
                }
              />
            </div>
            <div className="ctl">
              <label className="lbl" htmlFor="cSpin">
                ঘূর্ণন গতি <output>{params.spin.toFixed(2)}×</output>
              </label>
              <input
                type="range"
                id="cSpin"
                min={0}
                max={2}
                step={0.05}
                value={params.spin}
                onChange={(e) =>
                  ctrlRef.current.updateParam("spin", parseFloat(e.target.value))
                }
              />
            </div>
            <div className="ctl">
              <label className="lbl" htmlFor="cGlow">
                গ্লো <output>{params.glow.toFixed(2)}</output>
              </label>
              <input
                type="range"
                id="cGlow"
                min={0}
                max={2}
                step={0.05}
                value={params.glow}
                onChange={(e) =>
                  ctrlRef.current.updateParam("glow", parseFloat(e.target.value))
                }
              />
            </div>
            <div className="ctl">
              <label className="lbl" htmlFor="cZoom">
                ক্যামেরা দূরত্ব <output>{params.dist.toFixed(1)}</output>
              </label>
              <input
                type="range"
                id="cZoom"
                min={6}
                max={14}
                step={0.1}
                value={params.dist}
                onChange={(e) =>
                  ctrlRef.current.updateParam("dist", parseFloat(e.target.value))
                }
              />
            </div>
            <div className="ctl">
              <label className="lbl" htmlFor="cLight">
                আলোর কোণ <output>{Math.round(params.light)}°</output>
              </label>
              <input
                type="range"
                id="cLight"
                min={0}
                max={360}
                step={1}
                value={params.light}
                onChange={(e) =>
                  ctrlRef.current.updateParam("light", parseFloat(e.target.value))
                }
              />
            </div>
            <div className="ctl">
              <label className="lbl" htmlFor="cParticles">
                কণা <output>{Math.round(params.particles)}</output>
              </label>
              <input
                type="range"
                id="cParticles"
                min={0}
                max={600}
                step={10}
                value={params.particles}
                onChange={(e) =>
                  ctrlRef.current.updateParam(
                    "particles",
                    parseFloat(e.target.value),
                  )
                }
              />
            </div>
            <div className="ctl colors">
              <label className="lbl">ক্যাপসুলের রঙ</label>
              <div className="swatches">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`sw${params.color === c ? " on" : ""}`}
                    data-c={c}
                    style={{ background: c, color: c }}
                    title={c}
                    aria-label={c}
                    onClick={() => ctrlRef.current.applyColor(c)}
                  />
                ))}
                <input
                  type="color"
                  id="cColor"
                  value={params.color}
                  title="নিজের রঙ"
                  aria-label="নিজের রঙ"
                  onChange={(e) => ctrlRef.current.applyColor(e.target.value)}
                />
              </div>
            </div>
            <div className="ctl toggles">
              <label className="switch">
                <input
                  type="checkbox"
                  checked={params.auto}
                  onChange={(e) =>
                    ctrlRef.current.updateParam("auto", e.target.checked)
                  }
                />
                <span className="tr" /> অটো-ঘূর্ণন
              </label>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={params.wire}
                  onChange={(e) =>
                    ctrlRef.current.updateParam("wire", e.target.checked)
                  }
                />
                <span className="tr" /> ওয়্যারফ্রেম / ঘোস্ট
              </label>
            </div>
            <div className="ctl ctl-actions">
              <button
                type="button"
                className="abtn rand"
                onClick={() => ctrlRef.current.randomParams()}
              >
                🎲 র‍্যান্ডম
              </button>
              <button
                type="button"
                className="abtn"
                onClick={() => ctrlRef.current.snapshot()}
              >
                📸 স্ন্যাপশট
              </button>
              <button
                type="button"
                className="abtn"
                onClick={() => ctrlRef.current.resetParams()}
              >
                ↺ রিসেট
              </button>
            </div>
          </div>
        </aside>

        {showLabToggle && (
          <button
            type="button"
            className="lab-toggle"
            onClick={() => setDockOpen(true)}
          >
            🎛️ ল্যাব
          </button>
        )}

        <div
          id="toast"
          role="status"
          className={`${toastMsg ? "show" : ""}${dockVisible && isMobile ? " toast-above-dock" : ""}`}
        >
          {toastMsg ?? ""}
        </div>
      </>
    );
  },
);

export default CapsuleStage;
