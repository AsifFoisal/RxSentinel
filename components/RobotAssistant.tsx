"use client";

/**
 * Floating 3D doctor-robot chatbot for the homepage.
 *
 * The cute "Medi-Bot" (see doctorRobot.ts): wide helmet head with
 * forehead mirror and big blue eyes, live ECG chest screen, unicycle
 * wheel, claw hands holding a red first-aid kit, bold ink outlines.
 * Pinned bottom-right, scroll- and cursor-driven; drag it to spin.
 * Its poses mirror the chat lifecycle — thinking = pulse check,
 * talking = wave. Clicking opens a chat panel backed by
 * POST /api/robot-chat (MongoDB + web search via the same LLM).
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
import {
  mountDoctorRobot,
  type RobotApiRef,
  type RobotMode,
} from "@/components/doctorRobot";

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
    setState: (s: RobotMode) => void;
    nudgeYaw: (d: number) => void;
    setScale: (s: number) => void;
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
    let cleanup: (() => void) | null = null;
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
      cleanup = mountDoctorRobot(
        THREE, canvas, mount, robotApiRef as RobotApiRef,
      );
      if (cleanup) setHasGl(true);
    })();
    return () => {
      disposed = true;
      cleanup?.();
      robotApiRef.current = null;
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
    const nextOpen = !open;
    setOpen(nextOpen);
    // Shrink/grow the robot INSIDE the 3D scene (smooth per-frame).
    // Resizing the canvas element instead would clear the WebGL
    // buffer mid-transition and make the robot vanish briefly.
    // Open: shrink hard so only its head/shoulders peek out below
    // the chat panel, freeing the screen height for the panel.
    robotApiRef.current?.setScale(nextOpen ? 0.42 : 1);
    if (nextOpen) robotApiRef.current?.setState("talking");
  };

  /* Drag horizontally to spin the robot; a click without drag
     toggles the chat. Drag distance past ~6px suppresses the click. */
  const dragRef = useRef<{ x: number; moved: boolean } | null>(null);
  const onRobotPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    dragRef.current = { x: e.clientX, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onRobotPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 2) d.moved = true;
    if (d.moved) {
      robotApiRef.current?.nudgeYaw(dx * 0.008);
      d.x = e.clientX;
    }
  };
  const onRobotPointerUp = () => {
    /* click fires after pointerup; onRobotClick reads dragRef */
  };
  const onRobotClick = () => {
    const wasDrag = dragRef.current?.moved ?? false;
    dragRef.current = null;
    if (wasDrag) return; // it was a spin, not a tap
    toggle();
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
            // Fills the screen height left after the shrunken robot's
            // peek strip below it (bottom-4 inset + ~88px robot peek
            // + 12px gap), so panel + robot together fit the viewport.
            className="flex h-[max(320px,calc(100dvh-7.5rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-white/12 bg-[#0b1220]/95 shadow-2xl backdrop-blur-md sm:h-[max(360px,calc(100dvh-8rem))]"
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

      {/* Doctor robot toggle: 3D canvas when WebGL works, emoji
          otherwise. Drag horizontally to spin it; a plain click
          (no drag) opens/closes the chat. */}
      <div className="group relative shrink-0">
        <button
          type="button"
          onClick={onRobotClick}
          onPointerDown={onRobotPointerDown}
          onPointerMove={onRobotPointerMove}
          onPointerUp={onRobotPointerUp}
          aria-label={open ? "রোবট চ্যাট বন্ধ করুন" : "রোবটের সাথে কথা বলুন"}
          aria-expanded={open}
          title="টেনে ঘোরান • ক্লিক করলে চ্যাট খুলবে"
          className={`relative block cursor-grab touch-none items-center justify-center overflow-visible rounded-[2rem] duration-300 active:cursor-grabbing ${
            // Fixed large canvas in both states — the robot shrinks
            // via in-scene scale (setScale), never via element resize,
            // so it stays visible shrinking in real time. Only the
            // fallback (no WebGL) box also shrinks with the state.
            hasGl
              ? "h-44 w-36 sm:h-56 sm:w-44"
              : open
                ? "h-28 w-24 sm:h-32 sm:w-28"
                : "h-44 w-36 sm:h-56 sm:w-44"
          } ${
            hasGl
              ? "bg-transparent"
              : "flex border border-white/15 bg-[#0b1220]/80 shadow-2xl backdrop-blur-md hover:border-accent/50"
          }`}
        >
          <span
            ref={mountRef}
            className="absolute inset-0 overflow-visible"
            aria-hidden
          >
            <canvas ref={canvasRef} className="h-full w-full" />
          </span>
          {!hasGl && (
            <span className="text-5xl" aria-hidden>
              🩺
            </span>
          )}
        </button>
        <span className="pointer-events-none absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow group-hover:scale-110">
          ?
        </span>
        <span className="pointer-events-none absolute top-1/2 right-full mr-3 hidden -translate-y-1/2 rounded-full bg-[#0b1220]/90 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-mist ring-1 ring-white/15 sm:block">
          জিজ্ঞেস করুন 💬
        </span>
      </div>
    </div>
  );
}
