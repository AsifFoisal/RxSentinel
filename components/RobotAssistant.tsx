"use client";

/**
 * Floating 3D robot chatbot for the homepage.
 *
 * A procedural Three.js robot (rounded head, glowing teal visor eyes,
 * antenna orbiting a tiny capsule, hover bob) pinned bottom-right.
 * Scroll-driven: its rotation, vertical drift and eye colour follow
 * page scroll progress, and it parks near the top-right once the
 * hero is scrolled past. Clicking the robot (or the chat button)
 * opens a chat panel that talks to POST /api/robot-chat — answers
 * grounded in our MongoDB medicine database + live web search via
 * the same LLM as the rest of the app.
 *
 * Three.js is loaded lazily (dynamic import) so it never blocks the
 * landing's own capsule scene, and the whole widget degrades to a
 * plain chat button if WebGL is unavailable.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import {
  ApiError,
  sendRobotChat,
  type ChatMessage,
  type RobotChatResponse,
} from "@/lib/api";
import { stripInlineCitations } from "@/lib/stripCitations";

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/** Markdown styling shared with ChatPanel (kept local so the robot
    panel can be darker/smaller without touching the scan chat). */
const markdownComponents = {
  p: ({ node: _node, ...props }: { node?: unknown }) => (
    <p className="mb-2 last:mb-0" {...props} />
  ),
  strong: ({ node: _node, ...props }: { node?: unknown }) => (
    <strong className="font-semibold text-mist" {...props} />
  ),
  em: ({ node: _node, ...props }: { node?: unknown }) => (
    <em {...props} />
  ),
  ul: ({ node: _node, ...props }: { node?: unknown }) => (
    <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0" {...props} />
  ),
  ol: ({ node: _node, ...props }: { node?: unknown }) => (
    <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0" {...props} />
  ),
  li: ({ node: _node, ...props }: { node?: unknown }) => (
    <li {...props} />
  ),
  a: ({ node: _node, ...props }: { node?: unknown }) => (
    // eslint-disable-next-line jsx-a11y/anchor-has-content
    <a
      className="font-medium text-accent underline"
      target="_blank"
      rel="noreferrer"
      {...props}
    />
  ),
  code: ({ node: _node, ...props }: { node?: unknown }) => (
    <code
      className="rounded bg-white/10 px-1 py-0.5 text-[13px] text-mist"
      {...props}
    />
  ),
};

interface RobotMsg extends ChatMessage {
  grounding?: RobotChatResponse["grounding"];
}

const GREETING: RobotMsg = {
  role: "assistant",
  content:
    "হ্যালো! আমি RxSentinel রোবট 🤖 আমাদের মেডিসিন ডাটাবেজ আর ইন্টারনেট ঘেঁটে উত্তর দিই। যেকোনো ওষুধের নাম লিখে জিজ্ঞেস করুন — যেমন ‘Napa কী কাজ করে?’ বা ‘Napa Extra আর Seclo একসাথে খাওয়া যাবে?’",
};

export default function RobotAssistant() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const robotApiRef = useRef<{
    setState: (s: "idle" | "thinking" | "talking") => void;
  } | null>(null);
  const [open, setOpen] = useState(false);
  const [hasGl, setHasGl] = useState(false);
  const [messages, setMessages] = useState<RobotMsg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openSources, setOpenSources] = useState<Record<number, boolean>>(
    {},
  );
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  /* ---------------------------------------------------------- 3D robot */
  useEffect(() => {
    let disposed = false;
    let raf = 0;
    let renderer: import("three").WebGLRenderer | null = null;
    let cleanupResize: (() => void) | null = null;

    (async () => {
      const mount = mountRef.current;
      const canvas = canvasRef.current;
      if (!mount || !canvas) return;
      let THREE: typeof import("three");
      try {
        THREE = await import("three");
      } catch {
        return; // plain button fallback stays
      }
      if (disposed) return;

      let glRenderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        glRenderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
        });
      } catch {
        return; // WebGL unavailable — fallback button only
      }
      renderer = glRenderer;
      setHasGl(true);
      glRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      glRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      glRenderer.toneMappingExposure = 1.15;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      camera.position.set(0, 1.15, 5.2);

      scene.add(new THREE.AmbientLight(0xbfd4ff, 0.75));
      const key = new THREE.DirectionalLight(0xffffff, 1.9);
      key.position.set(3.5, 5, 4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x38bdf8, 1.1);
      rim.position.set(-4, 2.5, -3);
      scene.add(rim);
      const accentLight = new THREE.PointLight(0x2dd4bf, 14, 0, 2);
      accentLight.position.set(0, 1.6, 2.2);
      scene.add(accentLight);

      /* ---- materials ---- */
      const shellMat = new THREE.MeshPhysicalMaterial({
        color: 0xe9f0ff,
        roughness: 0.28,
        metalness: 0.15,
        clearcoat: 0.7,
        clearcoatRoughness: 0.25,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: 0x1b2a44,
        roughness: 0.45,
        metalness: 0.55,
      });
      const tealMat = new THREE.MeshStandardMaterial({
        color: 0x14b8a6,
        roughness: 0.35,
        metalness: 0.3,
        emissive: 0x0d9488,
        emissiveIntensity: 0.55,
      });
      const visorMat = new THREE.MeshPhysicalMaterial({
        color: 0x0a1626,
        roughness: 0.12,
        metalness: 0.4,
        clearcoat: 1,
      });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0x2dd4bf,
        emissive: 0x2dd4bf,
        emissiveIntensity: 2.4,
        roughness: 0.4,
      });
      const botMat = new THREE.MeshPhysicalMaterial({
        color: 0xf4f7fb,
        roughness: 0.32,
        metalness: 0.1,
        clearcoat: 0.6,
      });

      /* ---- robot build (procedural, capsule-pilled) ---- */
      const root = new THREE.Group(); // scroll choreography
      const spin = new THREE.Group(); // idle rotation
      const bob = new THREE.Group(); // hover bob
      root.add(spin);
      spin.add(bob);
      scene.add(root);

      // Body: squashed capsule shell (off-white bottom, teal chest)
      const bodyGeo = new THREE.CapsuleGeometry(0.52, 0.5, 8, 32);
      const body = new THREE.Mesh(bodyGeo, botMat);
      body.position.y = 0.15;
      body.scale.set(1, 0.92, 0.82);
      bob.add(body);
      const chestGeo = new THREE.SphereGeometry(0.54, 32, 20, 0, TAU, 0, Math.PI * 0.62);
      const chest = new THREE.Mesh(chestGeo, tealMat);
      chest.position.y = 0.19;
      chest.rotation.x = Math.PI;
      chest.scale.set(1, 0.92, 0.83);
      bob.add(chest);
      // Belt ring
      const belt = new THREE.Mesh(
        new THREE.TorusGeometry(0.5, 0.045, 12, 48),
        darkMat,
      );
      belt.rotation.x = Math.PI / 2;
      belt.position.y = -0.08;
      bob.add(belt);
      // Chest core light (pulses)
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x2dd4bf,
        emissive: 0x2dd4bf,
        emissiveIntensity: 2,
        roughness: 0.4,
      });
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 24), coreMat);
      core.position.set(0, 0.28, 0.46);
      bob.add(core);

      // Head group (tilts toward scroll / look direction)
      const head = new THREE.Group();
      head.position.y = 1.02;
      bob.add(head);
      const headGeo = new THREE.SphereGeometry(0.58, 48, 32);
      const headMesh = new THREE.Mesh(headGeo, shellMat);
      headMesh.scale.set(1.08, 0.88, 0.95);
      head.add(headMesh);
      // Face visor
      const visor = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 48, 32, -0.85, 1.7, 0.9, 1.35),
        visorMat,
      );
      visor.scale.set(1.05, 0.85, 0.96);
      visor.rotation.y = -Math.PI / 2 + Math.PI;
      visor.position.set(0, 0.02, 0.06);
      head.add(visor);
      // Eyes (blink + colour by state)
      const eyeGeo = new THREE.SphereGeometry(0.075, 20, 20);
      const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
      eyeL.position.set(-0.21, 0.05, 0.5);
      eyeL.scale.set(1, 1.25, 0.5);
      const eyeR = eyeL.clone();
      eyeR.material = eyeMat;
      eyeR.position.x = 0.21;
      head.add(eyeL, eyeR);
      // Smile light-strip
      const smile = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.022, 8, 32, Math.PI * 0.7),
        eyeMat,
      );
      smile.position.set(0, -0.12, 0.52);
      smile.rotation.z = Math.PI * 1.15;
      smile.rotation.x = -0.18;
      head.add(smile);
      // Ear caps
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.13, 0.1, 24),
          tealMat,
        );
        ear.rotation.z = Math.PI / 2;
        ear.position.set(sx * 0.62, 0, 0);
        head.add(ear);
      }
      // Antenna + orbiting mini capsule
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.34, 12),
        darkMat,
      );
      stem.position.y = 0.58;
      head.add(stem);
      const antennaBall = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 20), eyeMat);
      antennaBall.position.y = 0.78;
      head.add(antennaBall);
      const orbit = new THREE.Group();
      orbit.position.y = 0.78;
      head.add(orbit);
      const pillTopMat = new THREE.MeshPhysicalMaterial({
        color: 0x2dd4bf,
        roughness: 0.25,
        clearcoat: 0.8,
      });
      const pillBotMat = new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.3,
        clearcoat: 0.6,
      });
      const pill = new THREE.Group();
      const pillTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 20, 12, 0, TAU, 0, Math.PI / 2),
        pillTopMat,
      );
      const pillBot = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 20, 12, 0, TAU, Math.PI / 2, Math.PI / 2),
        pillBotMat,
      );
      pillTop.position.y = 0.045;
      pillBot.position.y = -0.045;
      pill.add(pillTop, pillBot);
      pill.position.x = 0.42;
      orbit.add(pill);
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.012, 8, 64),
        new THREE.MeshStandardMaterial({
          color: 0x2dd4bf,
          emissive: 0x2dd4bf,
          emissiveIntensity: 0.9,
          transparent: true,
          opacity: 0.55,
        }),
      );
      orbitRing.rotation.x = Math.PI / 2.4;
      orbit.add(orbitRing);

      // Arms (wave when open / talking)
      const armGeo = new THREE.CapsuleGeometry(0.09, 0.3, 6, 16);
      const mkArm = (sx: number) => {
        const g = new THREE.Group();
        g.position.set(sx * 0.56, 0.42, 0);
        const m = new THREE.Mesh(armGeo, shellMat);
        m.position.y = -0.22;
        g.add(m);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 20), tealMat);
        hand.position.y = -0.46;
        g.add(hand);
        g.rotation.z = sx * 0.35;
        return g;
      };
      const armL = mkArm(-1);
      const armR = mkArm(1);
      bob.add(armL, armR);

      /* ---- state + scroll ---- */
      let mode: "idle" | "thinking" | "talking" = "idle";
      robotApiRef.current = {
        setState: (s) => {
          mode = s;
        },
      };
      const clock = new THREE.Clock();
      let blinkT = 2.2 + Math.random() * 2;
      let smoothScroll = 0;

      const resize = () => {
        const w = mount.clientWidth || 180;
        const h = mount.clientHeight || 180;
        glRenderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      cleanupResize = resize;
      const ro = typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(resize)
        : null;
      ro?.observe(mount);
      const onWinResize = () => resize();
      window.addEventListener("resize", onWinResize);

      const tick = () => {
        if (disposed) return;
        raf = requestAnimationFrame(tick);
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;

        // Scroll progress 0..1 (page) drives choreography.
        const doc = document.documentElement;
        const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
        const target = clamp(window.scrollY / maxScroll, 0, 1);
        smoothScroll = lerp(smoothScroll, target, 1 - Math.pow(0.0015, dt));

        // Idle spin + scroll spin; thinking = faster spin + lean.
        const spinSpeed =
          mode === "thinking" ? 2.6 : mode === "talking" ? 0.7 : 0.45;
        spin.rotation.y += dt * spinSpeed + dt * smoothScroll * 1.2;
        // Vertical drift follows scroll: rises near top, settles mid-page.
        root.position.y = Math.sin(smoothScroll * Math.PI * 2) * 0.18;
        root.rotation.z = Math.sin(smoothScroll * Math.PI) * 0.08;
        // Bob + breath.
        bob.position.y = Math.sin(t * 1.8) * 0.07;
        bob.rotation.x = Math.sin(t * 1.3) * 0.03;
        // Head looks around; tilts when thinking.
        head.rotation.y = Math.sin(t * 0.55) * (mode === "idle" ? 0.32 : 0.12);
        head.rotation.x = lerp(
          head.rotation.x,
          mode === "thinking" ? 0.28 : Math.sin(t * 0.8) * 0.06,
          dt * 6,
        );
        head.rotation.z = mode === "thinking" ? Math.sin(t * 6) * 0.06 : 0;
        // Orbit pill.
        orbit.rotation.y = t * 1.6;
        pill.rotation.z = t * 2.2;
        // Arms: wave when talking, scratch when thinking.
        if (mode === "talking") {
          armR.rotation.z = -2.2 + Math.sin(t * 7) * 0.45;
          armL.rotation.z = 0.35 + Math.sin(t * 1.8) * 0.12;
        } else if (mode === "thinking") {
          armR.rotation.z = lerp(armR.rotation.z, -0.7, dt * 5);
          armR.rotation.x = Math.sin(t * 3) * 0.4;
          armL.rotation.z = 0.35;
          armL.rotation.x = 0;
        } else {
          armR.rotation.z = lerp(armR.rotation.z, -0.35, dt * 4);
          armR.rotation.x = 0;
          armL.rotation.z = 0.35 + Math.sin(t * 1.8) * 0.08;
          armL.rotation.x = 0;
        }
        // Blink.
        blinkT -= dt;
        if (blinkT <= 0) blinkT = 2.2 + Math.random() * 2.6;
        const blinkPhase = blinkT < 0.14 ? Math.sin((blinkT / 0.14) * Math.PI) : 0;
        const eyeScaleY = 1.25 - blinkPhase * 1.1;
        eyeL.scale.y = eyeScaleY;
        eyeR.scale.y = eyeScaleY;
        // Eye colour / intensity by mode + scroll section tint.
        const c =
          mode === "thinking"
            ? new THREE.Color(0xf59e0b)
            : mode === "talking"
              ? new THREE.Color(0x38bdf8)
              : new THREE.Color(0x2dd4bf).lerp(
                  new THREE.Color(0xa78bfa),
                  smoothScroll,
                );
        eyeMat.emissive.copy(c);
        eyeMat.color.copy(c);
        eyeMat.emissiveIntensity =
          mode === "idle" ? 2.1 + Math.sin(t * 2.4) * 0.35 : 2.8;
        coreMat.emissive.copy(c);
        coreMat.color.copy(c);
        coreMat.emissiveIntensity = 1.7 + Math.sin(t * 3) * 0.5;
        antennaBall.scale.setScalar(1 + Math.sin(t * 4) * 0.12);

        glRenderer.render(scene, camera);
      };
      tick();

      return () => {
        ro?.disconnect();
        window.removeEventListener("resize", onWinResize);
      };
    })().then((cleanup) => {
      // one-time cleanup registration is handled below via effect teardown
      void cleanup;
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanupResize?.();
      robotApiRef.current = null;
      (renderer as { dispose?: () => void } | null)?.dispose?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* -------------------------------------------------------------- chat */
  const ask = useCallback(async () => {
    const question = input.trim();
    if (!question || sending) return;
    setError(null);
    const next: RobotMsg[] = [
      ...messages,
      { role: "user", content: question },
    ];
    setMessages(next);
    setInput("");
    setSending(true);
    robotApiRef.current?.setState("thinking");
    try {
      const res = await sendRobotChat(next);
      robotApiRef.current?.setState("talking");
      setMessages([
        ...next,
        {
          role: "assistant",
          content: res.answer,
          sources: res.sources ?? [],
          grounding: res.grounding,
        },
      ]);
      window.setTimeout(
        () => robotApiRef.current?.setState("idle"),
        2600,
      );
    } catch (e) {
      robotApiRef.current?.setState("idle");
      setError(
        e instanceof ApiError && e.status === 503
          ? "রোবট এখন ব্যস্ত/বন্ধ আছে — একটু পরে আবার চেষ্টা করুন।"
          : "রোবটের সাথে কথা হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।",
      );
    } finally {
      setSending(false);
    }
  }, [input, messages, sending]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const toggle = () => {
    setOpen((v) => !v);
    if (!open) robotApiRef.current?.setState("talking");
  };

  return (
    <div className="print-hide fixed right-4 bottom-4 z-[70] flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      <AnimatePresence>
        {open && (
          <motion.section
            key="robot-panel"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex h-[min(560px,72vh)] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-white/12 bg-[#0b1220]/95 shadow-2xl backdrop-blur-md"
            aria-label="রোবট সহকারী চ্যাট"
          >
            <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
              <span
                aria-hidden
                className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/15 text-base ring-1 ring-accent/35"
              >
                🤖
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold text-mist">
                  RxSentinel রোবট
                </p>
                <p className="truncate text-xs text-fog">
                  ডাটাবেজ + ইন্টারনেট থেকে উত্তর দেয়
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="চ্যাট বন্ধ করুন"
                className="flex h-9 w-9 items-center justify-center rounded-full text-fog transition hover:bg-white/10 hover:text-mist"
              >
                ✕
              </button>
            </header>

            <div
              ref={scrollRef}
              className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
            >
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm ${
                    m.role === "user"
                      ? "ml-auto bg-accent text-[#04211c]"
                      : "mr-auto bg-white/[0.06] text-mist ring-1 ring-white/10"
                  }`}
                >
                  <p
                    className={`mb-1 text-[11px] font-semibold ${
                      m.role === "user" ? "text-[#04211c]/70" : "text-fog"
                    }`}
                  >
                    {m.role === "user" ? "আপনি" : "🤖 রোবট"}
                    {m.grounding && (
                      <span className="ml-2 font-normal">
                        {m.grounding.db ? "🗄️ ডাটাবেজ" : ""}
                        {m.grounding.db && m.grounding.web ? " · " : ""}
                        {m.grounding.web ? "🌐 ওয়েব" : ""}
                        {!m.grounding.db && !m.grounding.web
                          ? "সূত্র ছাড়া"
                          : ""}
                      </span>
                    )}
                  </p>
                  {m.role === "assistant" ? (
                    <div className="leading-relaxed">
                      <ReactMarkdown components={markdownComponents}>
                        {stripInlineCitations(m.content)}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}
                  {m.role === "assistant" &&
                    m.sources &&
                    m.sources.length > 0 && (
                      <div className="mt-2 border-t border-white/10 pt-2 text-xs text-fog">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenSources((prev) => ({
                              ...prev,
                              [i]: !prev[i],
                            }))
                          }
                          aria-expanded={Boolean(openSources[i])}
                          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-fog transition hover:border-accent/40 hover:text-mist"
                        >
                          সূত্র ({m.sources.length})
                          <span aria-hidden>
                            {openSources[i] ? "▴" : "▾"}
                          </span>
                        </button>
                        {openSources[i] && (
                          <ul className="mt-2 list-disc space-y-1 pl-5">
                            {m.sources.map((s, j) => (
                              <li
                                key={`${s.id}-${j}`}
                                className="break-words"
                              >
                                <span className="font-medium text-mist">
                                  {s.source}:
                                </span>{" "}
                                {s.text}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                </motion.div>
              ))}
              {sending && (
                <p className="text-sm text-fog">
                  <span className="animate-pulse">🤖 ভাবছে…</span>
                </p>
              )}
              {error && (
                <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300 ring-1 ring-red-500/30">
                  {error}
                </p>
              )}
            </div>

            <form
              className="flex gap-2 border-t border-white/10 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                void ask();
              }}
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="ওষুধের নাম লিখে জিজ্ঞেস করুন…"
                aria-label="রোবটকে প্রশ্ন করুন"
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-sm text-mist placeholder:text-fog focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="min-h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-[#04211c] transition hover:bg-accent/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-fog"
              >
                পাঠান
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Robot button: 3D canvas when WebGL works, emoji otherwise. */}
      <button
        type="button"
        onClick={toggle}
        aria-label={open ? "রোবট চ্যাট বন্ধ করুন" : "রোবটের সাথে কথা বলুন"}
        aria-expanded={open}
        className="group relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#0b1220]/80 shadow-2xl backdrop-blur-md transition hover:border-accent/50 sm:h-24 sm:w-24"
      >
        <span
          ref={mountRef}
          className="absolute inset-0 overflow-hidden rounded-full"
          aria-hidden
        >
          <canvas ref={canvasRef} className="h-full w-full" />
        </span>
        {!hasGl && (
          <span className="text-4xl" aria-hidden>
            🤖
          </span>
        )}
        <span className="pointer-events-none absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow group-hover:scale-110">
          ?
        </span>
        <span className="pointer-events-none absolute right-full mr-3 hidden rounded-full bg-[#0b1220]/90 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-mist ring-1 ring-white/15 sm:block">
          জিজ্ঞেস করুন 💬
        </span>
      </button>
    </div>
  );
}
