"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type * as THREE from "three";
import Link from "next/link";
import ScanExperience from "@/components/ScanExperience";
import ResultsView from "@/components/ResultsView";
import ReportPrintView from "@/components/ReportPrintView";
import RobotAssistant from "@/components/RobotAssistant";
import type { ScanResponse } from "@/lib/api";

// Port of Asif's index.html landing: 6 scroll-driven sections with a
// Three.js capsule. Content is aligned to the real project — hero
// stats are the verified Phase 1 counts (26,205 brands / 1,990
// generics / 160,235 interaction pairs).
//
// The capsule is built as TWO rigid halves (the same silhouette as
// before: teal top, off-white bottom, white seam). Every "স্ক্যান"
// button opens it: the capsule slides to the centre, straightens and
// splits along its seam, and the scanner panel unfolds from the gap.
// The panel is positioned from the halves' projected cut planes, so
// it always sits exactly between them at any size or scroll position.
const DOT_LABELS = [
  "Section 1",
  "Section 2",
  "Section 3",
  "Section 4",
  "Section 5",
  "Section 6",
  "Section 7",
];

type CapsuleController = {
  open: () => void;
  close: () => void;
  toggleSound: () => void;
};

const readSoundPref = () => {
  try {
    return localStorage.getItem("rx-sound") !== "off";
  } catch {
    return true;
  }
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeIO = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const TAU = Math.PI * 2;

export default function LandingPage() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const dotsRef = useRef<HTMLElement | null>(null);
  const dotRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const sectionElsRef = useRef<HTMLElement[]>([]);
  const reducedRef = useRef(false);

  const modalRef = useRef<HTMLElement | null>(null);
  const coreGlowRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const ctrlRef = useRef<CapsuleController>({
    open: () => {},
    close: () => {},
    toggleSound: () => {},
  });
  const scanningRef = useRef(false);
  const soundRef = useRef(true);
  // The capsule's upload step hands its result here; the report opens
  // in a separate modal over the same dimmed backdrop.
  const resultCloseRef = useRef<HTMLButtonElement | null>(null);

  const [scanning, setScanning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [result, setResult] = useState<ScanResponse | null>(null);

  useEffect(() => {
    soundRef.current = readSoundPref();
    setSoundOn(soundRef.current);
  }, []);

  const handleScanState = (s: boolean) => {
    scanningRef.current = s;
    setScanning(s);
  };

  /* Scan finished: the capsule shuts first, then the report opens over
     the same backdrop. The capsule signals "capsule-closed" from its
     loop, so the report never appears mid-animation. */
  const pendingResultRef = useRef<ScanResponse | null>(null);
  const handleResult = (scan: ScanResponse) => {
    pendingResultRef.current = scan;
    ctrlRef.current.close();
    // Safety net: if the capsule was already shut, show it right away.
    window.setTimeout(() => {
      if (pendingResultRef.current) {
        setResult(pendingResultRef.current);
        pendingResultRef.current = null;
      }
    }, 1600);
  };

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onClosed = () => {
      if (!pendingResultRef.current) return;
      setResult(pendingResultRef.current);
      pendingResultRef.current = null;
    };
    root.addEventListener("capsule-closed", onClosed);
    return () => root.removeEventListener("capsule-closed", onClosed);
  }, []);

  const closeResult = () => setResult(null);

  const printResult = () => {
    if (result) window.print();
  };

  /* Escape closes the report first, then the capsule. Body scroll is
     locked while either is open; the capsule's own lock handles its
     own state, so the report only has to keep the page still while
     the capsule is already shutting. */
  useEffect(() => {
    if (!result) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setResult(null);
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [result]);

  useEffect(() => {
    if (!result) return;
    const root = rootRef.current;
    root?.classList.add("result-open");
    document.body.classList.add("capsule-locked");
    return () => {
      root?.classList.remove("result-open");
      document.body.classList.remove("capsule-locked");
    };
  }, [result]);

  useEffect(() => {
    if (!result) return;
    const t = window.setTimeout(
      () => resultCloseRef.current?.focus({ preventScroll: true }),
      60,
    );
    return () => window.clearTimeout(t);
  }, [result]);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const progress = progressRef.current;
    const header = headerRef.current;
    const dotsNav = dotsRef.current;
    const modal = modalRef.current;
    const coreGlow = coreGlowRef.current;
    const closeBtn = closeBtnRef.current;
    if (
      !root ||
      !canvas ||
      !progress ||
      !header ||
      !dotsNav ||
      !modal ||
      !coreGlow ||
      !closeBtn
    )
      return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    reducedRef.current = reduced;

    const sections = Array.from(
      root.querySelectorAll<HTMLElement>("section[data-scene]"),
    );
    sectionElsRef.current = sections;
    const dots = dotRefs.current;

    /* reveal-on-scroll */
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.2 },
    );
    root.querySelectorAll(".reveal").forEach((el) => io.observe(el));

    /* scroll state */
    let scrollY_ = window.scrollY;
    let anchors: number[] = [];
    let maxScroll = 1;
    let activeIdx = -1;
    const measure = () => {
      anchors = sections.map((s) => s.offsetTop);
      maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
    };
    const onScroll = () => {
      scrollY_ = window.scrollY;
    };
    const onResizeMeasure = () => {
      requestAnimationFrame(measure);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResizeMeasure);
    window.addEventListener("load", measure);
    if (document.fonts?.ready) void document.fonts.ready.then(measure);
    measure();

    /* where are we between sections? → {i, f (smoothstepped)} */
    const sceneState = () => {
      const y = scrollY_;
      let i = 0;
      while (i < anchors.length - 1 && y >= anchors[i + 1]) i++;
      const a = anchors[i];
      const b = anchors[Math.min(i + 1, anchors.length - 1)];
      let f = b > a ? Math.min(1, Math.max(0, (y - a) / (b - a))) : 0;
      f = f * f * (3 - 2 * f); // smoothstep
      return { i, f };
    };

    /* ================= CAPSULE OPEN STATE =================
       The provided file's state: t eases 0→1 toward target, e is the
       eased value, flare is the opening burst that peaks mid-way. */
    const cap = {
      t: 0,
      target: 0,
      open: false,
      closing: false,
      dur: reduced ? 0.35 : 1.15,
      gap: 16,
    };
    let lastTrigger: HTMLElement | null = null;
    let burstQueued = 0;
    let modalFocused = false;

    /* ---------- UI loop (runs even if WebGL fails) ---------- */
    let uiRaf = 0;
    const uiTick = () => {
      const { i, f } = sceneState();
      if (!cap.open) {
        progress.style.transform = `scaleX(${Math.min(1, scrollY_ / maxScroll)})`;
        header.classList.toggle("scrolled", scrollY_ > 40);
      }
      const idx = Math.min(sections.length - 1, Math.round(i + f));
      if (idx !== activeIdx) {
        activeIdx = idx;
        dots.forEach((d, k) => d?.classList.toggle("on", k === idx));
      }
      uiRaf = requestAnimationFrame(uiTick);
    };

    /* ---------------- SFX (whoosh · pop · chime) ---------------- */
    const SFX = {
      ctx: null as AudioContext | null,
      master: null as GainNode | null,
      noise: null as AudioBuffer | null,
      ensure() {
        if (!this.ctx) {
          try {
            const AC =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext: typeof AudioContext })
                .webkitAudioContext;
            this.ctx = new AC();
            this.master = this.ctx.createGain();
            this.master.gain.value = soundRef.current ? 0.4 : 0;
            this.master.connect(this.ctx.destination);
            const n = this.ctx.sampleRate;
            this.noise = this.ctx.createBuffer(1, n, n);
            const d = this.noise.getChannelData(0);
            for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
          } catch {
            /* no audio — the opening stays silent */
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
      blip(f: number, dur: number, vol: number, delay = 0) {
        if (!this.ctx || !this.master || !soundRef.current) return;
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
      whoosh(up: boolean, dur = 0.55, delay = 0) {
        if (!this.ctx || !this.master || !this.noise || !soundRef.current)
          return;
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
      pop(delay = 0) {
        if (!this.ctx || !this.master || !soundRef.current) return;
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
      chime(delay = 0) {
        [523.25, 659.25, 783.99].forEach((f, i) =>
          this.blip(f, 0.32, 0.055, delay + i * 0.09),
        );
      },
    };

    /* ---------------- open / close ---------------- */
    const setOpen = (v: boolean) => {
      if (cap.open === v) return;
      if (v) {
        cap.open = true;
        cap.target = 1;
        cap.closing = false; // re-opened mid-close — keep the layer on
        lastTrigger =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        root.classList.add("capsule-open");
        document.body.classList.add("capsule-locked");
        modal.setAttribute("aria-hidden", "false");
        modal.removeAttribute("inert");
        SFX.ensure();
        const d = Math.max(0.3, cap.dur);
        SFX.whoosh(true, Math.min(0.6, d * 0.55));
        SFX.pop(d * 0.12);
        SFX.chime(d * 0.7);
        burstQueued = 1;
      } else {
        // A scan in flight owns the screen — the progress modal cannot
        // be dismissed, so the capsule must not close under it.
        if (scanningRef.current) return;
        cap.open = false;
        cap.target = 0;
        // The open layer (backdrop, raised canvas, scroll lock) stays on
        // until the closing animation finishes — the loop removes it
        // when t reaches 0, so the capsule visibly snaps shut first.
        cap.closing = true;
        modal.setAttribute("aria-hidden", "true");
        modal.setAttribute("inert", "");
        SFX.whoosh(false, 0.5);
        SFX.pop(0.45);
        modalFocused = false;
      }
    };
    const closeCapsule = () => {
      if (scanningRef.current) return;
      setOpen(false);
    };
    const toggleSound = () => {
      soundRef.current = !soundRef.current;
      SFX.ensure();
      if (SFX.master) SFX.master.gain.value = soundRef.current ? 0.4 : 0;
      try {
        localStorage.setItem("rx-sound", soundRef.current ? "on" : "off");
      } catch {
        /* private mode — the toggle still works for the session */
      }
      setSoundOn(soundRef.current);
      if (soundRef.current) SFX.blip(880, 0.08, 0.07);
    };
    ctrlRef.current = {
      open: () => setOpen(true),
      close: closeCapsule,
      toggleSound,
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

    /* ---------------- 3D ---------------- */
    let disposed = false;
    // Where the closed capsule sits on screen — clicking it opens it.
    const capScreen = { x: 0, y: 0, r: 0 };
    let threeFrame:
      | ((dt: number, time: number, e: number, flare: number) => void)
      | null = null;
    let renderer: import("three").WebGLRenderer | null = null;
    let onResize3d: (() => void) | null = null;
    let onPointerMove: ((e: PointerEvent) => void) | null = null;

    async function init3D(glCanvas: HTMLCanvasElement) {
      const THREE = await import("three");
      if (disposed) return;

      /* Keyframes — one per section. p: position · r: rotation ·
         s: scale · o: opacity · c: accent light colour. */
      const KEYS = [
        { p: [2.7, 0.1, 0.0], r: [0.25, 0.5, -0.6], s: 1.18, o: 1.0, c: 0x2dd4bf }, // hero
        { p: [-2.7, 0.15, 0.3], r: [0.2, -0.7, 0.55], s: 0.95, o: 1.0, c: 0x38bdf8 }, // scan
        { p: [2.8, -0.1, -0.6], r: [0.5, 1.2, -0.35], s: 0.8, o: 1.0, c: 0xa78bfa }, // engine
        { p: [-2.6, 0.0, 0.5], r: [0.15, 0.4, 1.35], s: 1.0, o: 1.0, c: 0xfbbf24 }, // reconciliation
        { p: [2.5, 0.25, 0.0], r: [0.3, -0.9, -0.7], s: 0.92, o: 1.0, c: 0xfb7185 }, // bangla
        { p: [0.0, 0.1, -2.6], r: [0.2, 0.3, -0.5], s: 1.35, o: 0.3, c: 0x34d399 }, // cta (behind text)
      ];

      const D = 10; // camera distance
      const R = 0.55; // capsule radius
      const LEN = 1.15; // straight barrel length
      const HALF_H = LEN / 2 + R; // half the capsule height

      const renderer_ = new THREE.WebGLRenderer({
        canvas: glCanvas,
        antialias: true,
        alpha: true,
      });
      renderer = renderer_;
      renderer_.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer_.setSize(window.innerWidth, window.innerHeight);
      renderer_.toneMapping = THREE.ACESFilmicToneMapping;
      renderer_.toneMappingExposure = 1.1;

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x070b14, 0.028);
      const camera = new THREE.PerspectiveCamera(
        45,
        window.innerWidth / window.innerHeight,
        0.1,
        100,
      );
      camera.position.set(0, 0, D);

      /* lights */
      scene.add(new THREE.AmbientLight(0xbfd4ff, 0.55));
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(3, 5, 4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x7dd3fc, 0.7);
      rim.position.set(-4, 2, -3);
      scene.add(rim);
      const accent = new THREE.PointLight(0x2dd4bf, 40, 0, 2);
      accent.position.set(-4, -2, 3);
      scene.add(accent);
      // The light that pours out of the capsule as it opens.
      const inner = new THREE.PointLight(0x2dd4bf, 0, 9, 2);
      scene.add(inner);

      /* baked environment — soft studio highlights on the shells */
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
          const blob = (cx: number, cy: number, r: number, col: string) => {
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
          scene.environment = tex;
        }
      } catch {
        /* no environment map — lights alone still read */
      }

      /* glow sprite texture */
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

      /* --- the capsule: two rigid halves that share the seam --- */
      const group = new THREE.Group(); // scroll choreography
      const spin = new THREE.Group(); // idle spin
      group.add(spin);
      scene.add(group);

      const shellTop = new THREE.MeshPhysicalMaterial({
        color: 0x14b8a6,
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.15,
        transparent: true,
        opacity: 1,
      });
      const shellBot = new THREE.MeshPhysicalMaterial({
        color: 0xf2f5fa,
        roughness: 0.22,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.15,
        transparent: true,
        opacity: 1,
      });
      const lipMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.02,
        transparent: true,
      });
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0xdfe7f2,
        roughness: 0.5,
        side: THREE.DoubleSide,
        transparent: true,
      });
      const cavMat = new THREE.MeshStandardMaterial({
        color: 0x0a1424,
        roughness: 0.65,
        emissive: 0x2dd4bf,
        emissiveIntensity: 0.15,
        side: THREE.DoubleSide,
        transparent: true,
      });

      const hemiGeoTop = new THREE.SphereGeometry(
        R,
        48,
        20,
        0,
        TAU,
        0,
        Math.PI / 2,
      );
      const hemiGeoBot = new THREE.SphereGeometry(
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

      const makeHalf = (sign: 1 | -1) => {
        const g = new THREE.Group();
        const shell = sign > 0 ? shellTop : shellBot;
        const hemi = new THREE.Mesh(
          sign > 0 ? hemiGeoTop : hemiGeoBot,
          shell,
        );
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
        spin.add(g);
        return { g };
      };
      const top = makeHalf(1);
      const bot = makeHalf(-1);

      /* energy seam — the band of light along the cut */
      const seamMat = new THREE.MeshStandardMaterial({
        color: 0x0b1220,
        emissive: 0x2dd4bf,
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 1,
      });
      const seam = new THREE.Mesh(
        new THREE.TorusGeometry(R + 0.014, 0.026, 14, 48),
        seamMat,
      );
      seam.rotation.x = Math.PI / 2;
      spin.add(seam);
      const seamGlow = glowTex
        ? new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: 0x2dd4bf,
              transparent: true,
              opacity: 0.4,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          )
        : null;
      if (seamGlow) {
        seamGlow.scale.setScalar(2);
        spin.add(seamGlow);
      }

      /* atmosphere */
      const halo = glowTex
        ? new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: 0x2dd4bf,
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

      /* orbiting satellites: mini tablet + two spheres */
      const sats: {
        m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
        r: number;
        w: number;
        ph: number;
      }[] = [];
      const satDefs = [
        { g: new THREE.CylinderGeometry(0.16, 0.16, 0.07, 24), c: 0xf2f5fa, r: 1.55, w: 0.7, ph: 0 },
        { g: new THREE.SphereGeometry(0.09, 16, 16), c: 0x38bdf8, r: 1.85, w: -0.5, ph: 2.1 },
        { g: new THREE.SphereGeometry(0.07, 16, 16), c: 0xfbbf24, r: 1.35, w: 0.9, ph: 4.2 },
      ];
      for (const d of satDefs) {
        const m = new THREE.Mesh(
          d.g,
          new THREE.MeshStandardMaterial({
            color: d.c,
            roughness: 0.4,
            transparent: true,
          }),
        );
        group.add(m);
        sats.push({ m, r: d.r, w: d.w, ph: d.ph });
      }

      /* drifting particles */
      const N = 260;
      const pGeo = new THREE.BufferGeometry();
      const pArr = new Float32Array(N * 3);
      for (let i = 0; i < N; i++)
        pArr.set(
          [
            (Math.random() - 0.5) * 18,
            (Math.random() - 0.5) * 12,
            (Math.random() - 0.5) * 8 - 2,
          ],
          i * 3,
        );
      pGeo.setAttribute("position", new THREE.BufferAttribute(pArr, 3));
      const points = new THREE.Points(
        pGeo,
        new THREE.PointsMaterial({
          color: 0x6ee7d8,
          size: 0.045,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      scene.add(points);

      /* opening burst pool */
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
      const bBase = new THREE.Color(0x2dd4bf).lerp(
        new THREE.Color(0xffffff),
        0.4,
      );
      const burst = (power = 1) => {
        if (reduced) return;
        for (let i = 0; i < BMAX; i++) {
          bPos[i * 3] = group.position.x + (Math.random() - 0.5) * 0.3;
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

      /* input — mouse parallax while closed */
      const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
      onPointerMove = (e: PointerEvent) => {
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });

      let mobile = window.innerWidth < 820;
      onResize3d = () => {
        mobile = window.innerWidth < 820;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer_.setSize(window.innerWidth, window.innerHeight);
      };
      window.addEventListener("resize", onResize3d);

      /* helpers */
      const cA = new THREE.Color();
      const cB = new THREE.Color();
      const targetP = new THREE.Vector3();
      const pT = new THREE.Vector3();
      const pB = new THREE.Vector3();
      const pC = new THREE.Vector3();
      let lastY = scrollY_;
      let vel = 0;
      let idle = 0;

      function frame(dt: number, t: number, e: number, flare: number) {
        const W = window.innerWidth;
        const H = window.innerHeight;
        const { i, f } = sceneState();
        const A = KEYS[i];
        const B = KEYS[Math.min(i + 1, KEYS.length - 1)];
        const damp = reduced ? 1 : 1 - Math.exp(-6 * dt);

        /* interpolated keyframe target */
        targetP.set(
          lerp(A.p[0], B.p[0], f),
          lerp(A.p[1], B.p[1], f),
          lerp(A.p[2], B.p[2], f),
        );
        const ts = lerp(A.s, B.s, f);
        const to = lerp(A.o, B.o, f);
        const keyRx = lerp(A.r[0], B.r[0], f);
        const keyRy = lerp(A.r[1], B.r[1], f);
        const keyRz = lerp(A.r[2], B.r[2], f);

        /* close opacity for this section */
        let toC = to;

        /* mobile: dock the capsule above the text, smaller & translucent */
        if (mobile) {
          targetP.x *= 0.18;
          targetP.y += 1.35;
          targetP.z -= 1.2;
          toC *= 0.55;
        }

        /* scroll-velocity kick + mouse parallax */
        vel = lerp(vel, (scrollY_ - lastY) * 0.002, 0.12);
        lastY = scrollY_;
        mouse.sx = lerp(mouse.sx, mouse.x, 0.06);
        mouse.sy = lerp(mouse.sy, mouse.y, 0.06);
        const px = reduced ? 0 : mouse.sx;
        const py = reduced ? 0 : mouse.sy;

        /* open: slide to the centre, come forward, straighten up */
        targetP.multiplyScalar(1 - e);
        targetP.z += 0.85 * e;
        group.position.lerp(
          targetP,
          reduced ? 1 : 1 - Math.exp(-(e > 0.001 ? 9 : 6) * dt),
        );

        group.rotation.x = lerp(
          group.rotation.x,
          lerp(keyRx + py * 0.14, 0, e),
          damp,
        );
        group.rotation.y = lerp(
          group.rotation.y,
          lerp(keyRy + px * 0.22, 0, e),
          damp,
        );
        group.rotation.z = lerp(
          group.rotation.z,
          lerp(keyRz + clamp(vel, -0.3, 0.3), 0, e),
          damp,
        );

        if (!reduced) idle += dt * 0.35; // idle spin
        spin.rotation.y = idle;

        /* ---- sizing: the open capsule frames the scanner panel ---- */
        const kpx = H / (2 * Math.tan((camera.fov * Math.PI) / 360));
        const depth = Math.max(2, D - group.position.z);
        const halfPx = (kpx * ts * HALF_H) / depth;
        const gap = cap.gap;
        const margin = mobile ? 12 : 20;
        /* Panel height: the scanner content (header, drop zone, camera
           button, footer) is ~600px tall and must fit WITHOUT an inner
           scroll. Give the panel almost the whole viewport height —
           reserving only a thin band so the split capsule shells still
           peek in above/below it — and shrink the group to fit via the
           scale below, instead of capping the panel at 560px (which
           starved the content and forced a scroll inside the modal). */
        const peek = clamp(H * 0.12, 56, 96); // both shells combined
        const targetH = clamp(H - 2 * margin - 2 * gap - peek, 150, 860);
        const total = targetH + 2 * gap + 2 * halfPx;
        const fit = Math.min(1, (H - 2 * margin) / Math.max(1, total));
        const openScale = Math.max(0.12, ts * fit);

        const s = lerp(group.scale.x, lerp(ts, openScale, e), damp);
        group.scale.setScalar(s);

        /* remember the capsule's screen circle for click-to-open */
        if (!cap.open) {
          pC.set(0, 0, 0).applyMatrix4(group.matrixWorld).project(camera);
          capScreen.x = ((pC.x + 1) * W) / 2;
          capScreen.y = ((1 - pC.y) * H) / 2;
          capScreen.r = Math.max(18, (kpx * s * R * 1.15) / Math.max(1, depth));
        }

        /* shells/fill fade with the section keyframe, solid when open */
        toC = lerp(toC, 1, e);
        shellTop.opacity = shellBot.opacity = toC;
        lipMat.opacity = wallMat.opacity = cavMat.opacity = toC;

        /* ---- split the halves so the panel fits between them ---- */
        const T = targetH / 2 + gap;
        const dTarget = (T * depth) / Math.max(0.001, kpx * openScale);
        const d = e * dTarget;
        top.g.position.y = d;
        bot.g.position.y = -d;
        group.updateMatrixWorld(true);

        /* panel from the real projected cut planes */
        pT.set(0, d, 0).applyMatrix4(group.matrixWorld).project(camera);
        pB.set(0, -d, 0).applyMatrix4(group.matrixWorld).project(camera);
        const yT = ((1 - pT.y) * H) / 2;
        const yB = ((1 - pB.y) * H) / 2;
        const cx = (((pT.x + pB.x) / 2 + 1) * W) / 2;
        const h = Math.max(0, yB - yT - 2 * gap);
        const capW = (2 * R * kpx * openScale) / depth;
        placeModal(
          cx,
          yT + gap,
          lerp(capW * 0.94, Math.min(720, W - 32), e),
          h,
          clamp((e - 0.1) / 0.42, 0, 1),
          lerp(26, 20, e),
        );

        /* ---- energy seam, cavity light, halo ---- */
        seamMat.opacity = clamp(1 - e * 1.45, 0, 1) * toC;
        seamMat.emissiveIntensity = 1.4 + flare * 7;
        if (seamGlow) {
          seamGlow.material.opacity =
            (0.3 + flare * 0.6) * clamp(1 - e * 0.7, 0, 1);
          seamGlow.scale.setScalar(1.7 + flare * 3.2);
        }
        cavMat.emissiveIntensity = 0.15 + e * 0.55;
        inner.intensity = flare * 55 + e * 5;
        inner.position.copy(group.position);
        if (halo) {
          halo.material.opacity = (0.11 + flare * 0.15) * (1 - e * 0.25);
          halo.scale.setScalar(lerp(6.5, 9, e));
          halo.position.set(group.position.x, group.position.y, -2);
        }
        auroras.forEach((a, k) => {
          a.material.opacity = (k ? 0.1 : 0.12) * (1 - e * 0.35);
        });
        coreGlow!.style.opacity = (Math.max(0, 1 - e * 2.2)).toFixed(3);

        /* accent light colour follows the section */
        cA.setHex(A.c);
        cB.setHex(B.c);
        accent.color.lerpColors(cA, cB, f);

        /* satellites + particles */
        const rad = lerp(1, 2.1, e);
        for (const s2 of sats) {
          const a = t * s2.w + s2.ph;
          s2.m.position.set(
            Math.cos(a) * s2.r * rad,
            Math.sin(a * 0.7) * 0.5 * rad,
            Math.sin(a) * s2.r * rad * 0.8,
          );
          s2.m.rotation.x = a;
          s2.m.rotation.z = a * 0.5;
          s2.m.material.opacity = toC * (1 - e);
        }
        if (!reduced) points.rotation.y += dt * 0.02;
        points.position.y = -(scrollY_ / maxScroll) * 1.5;

        /* burst */
        let any = false;
        for (let bi = 0; bi < BMAX; bi++) {
          if (bLife[bi] <= 0) {
            bCol[bi * 3] = bCol[bi * 3 + 1] = bCol[bi * 3 + 2] = 0;
            continue;
          }
          any = true;
          bLife[bi] -= dt / 1.15;
          const dr = 1 - 1.9 * dt;
          bVel[bi * 3] *= dr;
          bVel[bi * 3 + 1] *= dr;
          bVel[bi * 3 + 2] *= dr;
          bPos[bi * 3] += bVel[bi * 3] * dt;
          bPos[bi * 3 + 1] += bVel[bi * 3 + 1] * dt;
          bPos[bi * 3 + 2] += bVel[bi * 3 + 2] * dt;
          const ff = Math.max(0, bLife[bi]) ** 2;
          bCol[bi * 3] = bBase.r * ff;
          bCol[bi * 3 + 1] = bBase.g * ff;
          bCol[bi * 3 + 2] = bBase.b * ff;
        }
        if (any) {
          bGeo.attributes.position.needsUpdate = true;
          bGeo.attributes.color.needsUpdate = true;
        }

        renderer_.render(scene, camera);
      }

      threeFrame = frame;
    }

    /* ---------------- no-GL fallback placement ---------------- */
    const placeFallback = (e: number) => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const w = Math.min(720, W - 32);
      const h = Math.min(560, H - 120);
      placeModal(
        W / 2,
        Math.max(70, (H - h) / 2),
        lerp(Math.max(240, w * 0.55), w, e),
        lerp(Math.max(120, h * 0.4), h, e),
        clamp((e - 0.1) / 0.42, 0, 1),
        lerp(26, 20, e),
      );
      coreGlow.style.opacity = Math.max(0, 1 - e * 2.2).toFixed(3);
    };

    /* ---------------- master loop ---------------- */
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const time = now / 1000;

      if (cap.t !== cap.target) {
        const step = dt / Math.max(0.25, cap.dur);
        cap.t = clamp(cap.t + Math.sign(cap.target - cap.t) * step, 0, 1);
        if (Math.abs(cap.t - cap.target) < 0.001) cap.t = cap.target;
      }
      const e = easeIO(cap.t);
      const flare = Math.sin(Math.PI * Math.min(1, cap.t * 1.4));

      /* the capsule has finished shutting — drop the open layer */
      if (cap.closing && cap.t <= 0) {
        cap.closing = false;
        root.classList.remove("capsule-open");
        document.body.classList.remove("capsule-locked");
        // The host may be waiting to show the report modal.
        root.dispatchEvent(new CustomEvent("capsule-closed"));
      }

      if (threeFrame) {
        try {
          threeFrame(dt, time, e, flare);
        } catch {
          threeFrame = null;
          root.classList.add("no3d");
        }
      } else {
        placeFallback(e);
      }

      /* focus follows the panel */
      if (cap.open && e > 0.92 && !modalFocused) {
        modalFocused = true;
        closeBtn.focus({ preventScroll: true });
      }
      if (!cap.open && e < 0.06 && modal.contains(document.activeElement)) {
        const trg = lastTrigger;
        if (trg && document.contains(trg)) trg.focus({ preventScroll: true });
      }
    };

    uiTick();
    raf = requestAnimationFrame(loop);

    /* ---------------- listeners ---------------- */
    /* Clicks on the empty area around the panel close the capsule. The
       canvas sits above the backdrop while open, so it catches those;
       the panel itself is above the canvas. */
    const onCanvasClick = () => {
      if (cap.open && !scanningRef.current) setOpen(false);
    };
    canvas.addEventListener("click", onCanvasClick);

    /* Closed: clicking the capsule itself opens it (as in the reference
       file). The canvas is pointer-events:none while closed, so the
       click lands on the page — only a hit inside the capsule's screen
       circle counts, and never on a link/button/field. */
    const onRootClick = (e: MouseEvent) => {
      if (cap.open) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("a,button,input,textarea,select,label")) return;
      const dx = e.clientX - capScreen.x;
      const dy = e.clientY - capScreen.y;
      if (Math.hypot(dx, dy) <= capScreen.r) setOpen(true);
    };
    root.addEventListener("click", onRootClick);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && cap.open && !scanningRef.current) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    init3D(canvas).catch((err) => {
      console.warn("3D disabled:", err);
      root.classList.add("no3d"); // page stays fully usable without WebGL
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(uiRaf);
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResizeMeasure);
      window.removeEventListener("load", measure);
      window.removeEventListener("keydown", onKeyDown);
      canvas.removeEventListener("click", onCanvasClick);
      root.removeEventListener("click", onRootClick);
      if (onResize3d) window.removeEventListener("resize", onResize3d);
      if (onPointerMove)
        window.removeEventListener("pointermove", onPointerMove);
      document.body.classList.remove("capsule-locked");
      root.classList.remove("capsule-open");
      io.disconnect();
      renderer?.dispose();
      ctrlRef.current = {
        open: () => {},
        close: () => {},
        toggleSound: () => {},
      };
    };
    // Mount-once: the scene, observers and listeners are set up once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scrollToSection = (i: number) => {
    sectionElsRef.current[i]?.scrollIntoView({
      behavior: reducedRef.current ? "auto" : "smooth",
    });
  };

  return (
    <div className="landing" ref={rootRef}>
      <div id="progress" ref={progressRef} />
      <canvas id="bg" ref={canvasRef} aria-hidden="true" />

      <header className="landing-header" ref={headerRef}>
        <div className="logo">
          💊 Rx<em>Sentinel</em>
        </div>
        <div className="nav-row">
          <Link href="/disease" className="landing-nav-link">
            রোগ
          </Link>
          <Link href="/medicines" className="landing-nav-link">
            ওষুধ
          </Link>
          <Link href="/reconcile" className="landing-nav-link">
            মিলান
          </Link>
        </div>
      </header>

      <nav id="dots" ref={dotsRef} aria-label="Section navigation">
        {DOT_LABELS.map((label, i) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            ref={(el) => {
              dotRefs.current[i] = el;
            }}
            onClick={() => scrollToSection(i)}
          />
        ))}
      </nav>

      <main className="landing-main">
        {/* 0 · HERO */}
        <section
          data-scene
          className="scene"
          style={{ "--acc": "#2dd4bf" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy">
              <div className="ghost en">Rx</div>
              <div className="tag reveal">
                <span className="pulse" /> AI-powered medicine safety ·
                বাংলাদেশ
              </div>
              <h1 className="reveal d1">
                ওষুধ কি সত্যিই <span className="hl">নিরাপদ?</span>
              </h1>
              <p className="sub reveal d2 en">
                Scan any prescription or medicine pack. RxSentinel reads it,
                checks it, and explains it — in simple Bangla anyone can
                understand.
              </p>
              <div className="cta-row reveal d3">
                <button
                  type="button"
                  className="btn solid"
                  onClick={() => ctrlRef.current.open()}
                >
                  স্ক্যান শুরু করুন
                </button>
                <a className="btn" href="#engine">
                  কীভাবে কাজ করে?
                </a>
              </div>
              <div className="stats reveal d4">
                <div className="stat">
                  <b>26,205</b>
                  <span>ব্র্যান্ড</span>
                </div>
                <div className="stat">
                  <b>1,990</b>
                  <span>জেনেরিক</span>
                </div>
                <div className="stat">
                  <b>160,235</b>
                  <span>ইন্টারঅ্যাকশন পেয়ার</span>
                </div>
              </div>
            </div>
          </div>
          <div className="scroll-hint">
            স্ক্রল করুন
            <br />↓
          </div>
        </section>

        {/* 1 · SCAN */}
        <section
          data-scene
          className="scene right"
          id="scan"
          style={{ "--acc": "#38bdf8" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy">
              <div className="ghost en">01</div>
              <div className="tag reveal">
                <span className="pulse" /> AI Intake
              </div>
              <h2 className="reveal d1">
                স্ক্যান করলেই <span className="hl">বুঝে নেয়</span>
              </h2>
              <p className="sub reveal d2">
                ছাপা লেখা হোক বা হাতে লেখা প্রেসক্রিপশন — AI সরাসরি
                পড়ে নেয়, নাম-মাত্রা-মেয়াদ এক স্ক্যানে। ক্যামেরা
                খুললেই স্ক্যান শুরু।
              </p>
              <div className="scanbox reveal d3">
                <div className="laser" />
                <div className="rx">
                  ℞ &nbsp;<b>Napa Extend</b> 665mg — 1+0+1
                  <br />
                  ℞ &nbsp;<b>Seclo</b> 20mg — 1+0+1 (খাওয়ার আগে)
                  <br />
                  ℞ &nbsp;
                  <i style={{ fontFamily: "var(--bn)" }}>
                    মোক্সাসিন ৪০০ …
                  </i>{" "}
                  ✍️
                </div>
                <span className="badge-ocr en">
                  VISION AI · ছাপা + হাতে লেখা
                </span>
              </div>
              <div className="cta-row reveal d4" style={{ marginTop: 18 }}>
                <button
                  type="button"
                  className="btn solid"
                  onClick={() => ctrlRef.current.open()}
                >
                  স্ক্যান করুন
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 2 · SAFETY ENGINE */}
        <section
          data-scene
          className="scene"
          id="engine"
          style={{ "--acc": "#a78bfa" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy" style={{ maxWidth: 640 }}>
              <div className="ghost en">02</div>
              <div className="tag reveal">
                <span className="pulse" /> Safety Engine
              </div>
              <h2 className="reveal d1">
                ৪টি সেফটি চেক, <span className="hl">একসাথে</span>
              </h2>
              <p className="sub reveal d2">
                প্রতিটি স্ক্যানে চারটি চেক চলে — ফলাফল এক নজরে: High ·
                Warning · Unknown · Low.
              </p>
              <div className="grid">
                <div className="card reveal d1">
                  <div className="ico">🧬</div>
                  <h3>ডুপ্লিকেট উপাদান</h3>
                  <p>দুই ব্র্যান্ডে একই জেনেরিক? ধরা পড়ে instantly।</p>
                </div>
                <div className="card reveal d2">
                  <div className="ico">⚡</div>
                  <h3>ড্রাগ ইন্টারঅ্যাকশন</h3>
                  <p>
                    DDInter 2.0 + verified-clear layer. Major / Moderate /
                    Minor.
                  </p>
                </div>
                <div className="card reveal d3">
                  <div className="ico">⚖️</div>
                  <h3>দৈনিক ডোজ লোড</h3>
                  <p>মোট ডোজ vs সর্বোচ্চ নিরাপদ মাত্রা — 1+0+1 বুঝে হিসাব।</p>
                </div>
                <div className="card reveal d4">
                  <div className="ico">📅</div>
                  <h3>মেয়াদ ও ব্যাচ</h3>
                  <p>Expired, ৩০ দিনে শেষ, বা অস্পষ্ট মেয়াদ — সবই flag হয়।</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3 · RECONCILIATION */}
        <section
          data-scene
          className="scene right"
          style={{ "--acc": "#fbbf24" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy">
              <div className="ghost en">03</div>
              <div className="tag reveal">
                <span className="pulse" /> Reconciliation
              </div>
              <h2 className="reveal d1">
                প্রেসক্রিপশন <span className="hl">বনাম</span> ফার্মেসি
              </h2>
              <p className="sub reveal d2">
                ডাক্তার যা লিখেছেন, ফার্মেসি যা দিলো — দুই স্ক্যান মিলিয়ে
                দেখা হয়। ভুল ওষুধ খাওয়ার আগেই ধরা পড়ে।
              </p>
              <div className="chips reveal d3">
                <span className="chip ok">✓ Matched</span>
                <span className="chip warn">⇄ Substituted</span>
                <span className="chip bad">⚠ Wrong strength</span>
                <span className="chip bad">✕ Missing</span>
                <span className="chip warn">+ Extra</span>
                <span className="chip warn">Δ Dose difference</span>
              </div>
            </div>
          </div>
        </section>

        {/* 4 · BANGLA RESULTS */}
        <section
          data-scene
          className="scene"
          style={{ "--acc": "#fb7185" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy">
              <div className="ghost en">04</div>
              <div className="tag reveal">
                <span className="pulse" /> Simple Bangla
              </div>
              <h2 className="reveal d1">
                ফলাফল <span className="hl">সহজ বাংলায়</span>
              </h2>
              <p className="sub reveal d2">
                এক লাইনে মূল কথা, প্রতিটি finding-এ এক সহজ বাক্য। জটিল
                বিস্তারিত থাকে আড়ালে — চাইলে PDF রিপোর্ট।
              </p>
              <div className="result reveal d3">
                <h3>⚠️ এই দুটি ওষুধ একসাথে খাবেন না</h3>
                <p>
                  একসাথে খেলে ঝুঁকি বাড়তে পারে — খাওয়ার আগে ডাক্তারের
                  পরামর্শ নিন।
                </p>
                <button type="button" className="more">
                  বিস্তারিত দেখুন →
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 5 · NEW FEATURES */}
        <section
          data-scene
          className="scene"
          style={{ "--acc": "#38bdf8" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy" style={{ maxWidth: 700 }}>
              <div className="ghost en">05</div>
              <div className="tag reveal">
                <span className="pulse" /> New in RxSentinel
              </div>
              <h2 className="reveal d1">
                নতুন যা <span className="hl">যোগ হয়েছে</span>
              </h2>
              <p className="sub reveal d2">
                স্ক্যানের বাইরেও এখন পুরো সিস্টেম — রোগ-অনুযায়ী যাচাই,
                ওষুধের ডিরেক্টরি, প্যাকেটের সত্যতা ও রিকল নোটিশ, আর
                হোমপেজেই ডাটাবেজ-ইন্টারনেট ঘেঁটা রোবট সহকারী।
              </p>
              <div className="grid">
                <Link href="/disease" className="card reveal d1">
                  <div className="ico">🩺</div>
                  <h3>রোগ অনুযায়ী যাচাই</h3>
                  <p>
                    রোগের নাম দিন, ওষুধের নাম বা প্যাকেটের ছবি দিন — ডাটাবেজের
                    ইন্ডিকেশনে মিলিয়ে AI বলে উপযুক্ত, আংশিক, নাকি তথ্য নেই।
                  </p>
                </Link>
                <Link href="/medicines" className="card reveal d2">
                  <div className="ico">🔎</div>
                  <h3>মেডিসিন ডিরেক্টরি</h3>
                  <p>
                    ২৬ হাজার+ ব্র্যান্ড: নাম, জেনেরিক, উপাদান বা কোম্পানি দিয়ে
                    খুঁজুন, শক্তি ও মোনোগ্রাফ এক প্যানেলে দেখুন।
                  </p>
                </Link>
                <div className="card reveal d3">
                  <div className="ico">🛡️</div>
                  <h3>সত্যতা ও রিকল যাচাই</h3>
                  <p>
                    প্যাকেটের কোম্পানি ও শক্তি ডাটাবেজের সঙ্গে মিলিয়ে দেখা হয়,
                    আর অফিসিয়াল সতর্কতা নোটিশ থাকলে High রিস্ক অ্যালার্ট।
                  </p>
                </div>
                <div className="card reveal d4">
                  <div className="ico">🤖</div>
                  <h3>রোবট সহকারী</h3>
                  <p>
                    হোমপেজের 3D ডাক্তার-রোবট — আমাদের ডাটাবেজ ও ইন্টারনেট
                    ঘেঁটে যেকোনো ওষুধ-প্রশ্নের উত্তর দেয়।
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6 · CTA */}
        <section
          data-scene
          className="scene center"
          id="cta"
          style={{ "--acc": "#34d399" } as CSSProperties}
        >
          <div className="inner">
            <div className="copy" style={{ maxWidth: 680 }}>
              <div className="tag reveal">
                <span className="pulse" /> RxSentinel
              </div>
              <h2 className="reveal d1">
                স্ক্যান করুন। বুঝে নিন।
                <br />
                <span className="hl">নিরাপদ থাকুন।</span>
              </h2>
              <p className="sub reveal d2">
                আপনার ওষুধের নিরাপত্তা — এখন আপনার হাতে, আপনার ভাষায়।
              </p>
              <div className="cta-row reveal d3">
                <button
                  type="button"
                  className="btn solid"
                  onClick={() => ctrlRef.current.open()}
                >
                  এখনই স্ক্যান করুন
                </button>
                <a
                  className="btn en"
                  href="https://github.com/AsifFoisal/RxSentinel"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub
                </a>
              </div>
              <footer className="landing-footer reveal d4">
                RxSentinel · Built with 💊 for Bangladesh · Data: Kaggle
                Global Medicine Directory + DDInter 2.0
              </footer>
            </div>
          </div>
        </section>
      </main>

      {/* ===== capsule → scanner panel ===== */}
      <button
        type="button"
        className="capsule-backdrop"
        aria-label="ক্যাপসুল বন্ধ করুন"
        tabIndex={-1}
        onClick={() => ctrlRef.current.close()}
      />

      <section
        id="capsuleModal"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="capTitle"
        tabIndex={-1}
      >
        <div id="coreGlow" ref={coreGlowRef} aria-hidden="true" />

        <div className="m-head">
          <div>
            <div className="m-kicker">RxSentinel · Live scan</div>
            <h2 id="capTitle">💊 স্ক্যান করুন</h2>
            <div className="m-meta">
              প্রেসক্রিপশন বা ওষুধের প্যাকেটের ছবি দিন — একসাথে একাধিক
              ছবিও চলবে। মেয়াদ দেখতে প্যাকেটের গায়ে EXP লেখা অংশের
              ছবিও দিন।
            </div>
          </div>
          <div className="m-head-actions">
            <button
              type="button"
              className={`m-sound${soundOn ? "" : " muted"}`}
              aria-pressed={soundOn}
              title={soundOn ? "শব্দ বন্ধ করুন" : "শব্দ চালু করুন"}
              aria-label={soundOn ? "শব্দ বন্ধ করুন" : "শব্দ চালু করুন"}
              onClick={() => ctrlRef.current.toggleSound()}
            >
              {soundOn ? "🔊" : "🔇"}
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              className="p-close"
              aria-label="ক্যাপসুল বন্ধ করুন"
              disabled={scanning}
              onClick={() => ctrlRef.current.close()}
            >
              ✕
            </button>
          </div>
        </div>

        <div className="m-scroll">
          <ScanExperience
            surface="capsule"
            onScanStateChange={handleScanState}
            onResult={handleResult}
          />
        </div>

        <div className="m-foot">
          <button
            type="button"
            className="btn solid"
            disabled={scanning}
            onClick={() => ctrlRef.current.close()}
          >
            💊 ক্যাপসুল বন্ধ করুন
          </button>
        </div>
      </section>

      {/* ===== results modal — opens on its own once a scan finishes ===== */}
      {result && (
        <section
          id="resultModal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resTitle"
          tabIndex={-1}
        >
          <div className="m-head">
            <div>
              <div className="m-kicker">RxSentinel · Scan report</div>
              <h2 id="resTitle">💊 নিরাপত্তা রিপোর্ট</h2>
              <div className="m-meta">
                {result.report
                  ? `${result.report.medicines_checked}টি ওষুধ যাচাই করা হয়েছে`
                  : "এই ছবি থেকে কোনো ওষুধ নিশ্চিত হয়নি"}
              </div>
            </div>
            <div className="m-head-actions">
              <button
                ref={resultCloseRef}
                type="button"
                className="p-close"
                aria-label="রিপোর্ট বন্ধ করুন"
                onClick={closeResult}
              >
                ✕
              </button>
            </div>
          </div>

          <div className="m-scroll">
            <div className="print-hide">
              <ResultsView
                prescription={result.prescription}
                report={result.report}
                onPrintReport={printResult}
              />
            </div>
            {/* Print-only Bangla report for the landing. */}
            <ReportPrintView
              prescription={result.prescription}
              report={result.report}
            />
          </div>

          <div className="m-foot">
            <button type="button" className="btn" onClick={printResult}>
              🖨️ PDF রিপোর্ট
            </button>
            <button
              type="button"
              className="btn solid"
              onClick={() => {
                setResult(null);
                ctrlRef.current.open();
              }}
            >
              🔄 নতুন স্ক্যান
            </button>
          </div>
        </section>
      )}

      {/* Floating 3D robot chatbot (homepage only) — scroll-driven,
          grounded in our DB + web via /api/robot-chat. */}
      <RobotAssistant />
    </div>
  );
}
