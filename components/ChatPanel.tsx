"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import {
  ApiError,
  sendChat,
  type ChatMessage,
  type Prescription,
  type SafetyReport,
} from "@/lib/api";
import { stripInlineCitations } from "@/lib/stripCitations";

interface ChatPanelProps {
  prescription: Prescription | null;
  report: SafetyReport | null;
}

/** Markdown elements in an assistant answer, styled to the tokens.
User messages stay plain text. */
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
  h1: ({ node: _node, ...props }: { node?: unknown }) => (
    <h3 className="mb-2 font-display text-base font-bold text-mist" {...props} />
  ),
  h2: ({ node: _node, ...props }: { node?: unknown }) => (
    <h3 className="mb-2 font-display text-base font-bold text-mist" {...props} />
  ),
  h3: ({ node: _node, ...props }: { node?: unknown }) => (
    <h3 className="mb-1 font-display text-sm font-bold text-mist" {...props} />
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
  blockquote: ({ node: _node, ...props }: { node?: unknown }) => (
    <blockquote
      className="mb-2 border-l-2 border-white/20 pl-3 italic last:mb-0"
      {...props}
    />
  ),
  hr: ({ node: _node, ...props }: { node?: unknown }) => (
    <hr className="my-3 border-white/10" {...props} />
  ),
};

export default function ChatPanel({ prescription, report }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Per-message source lists start collapsed — the bubble shows a
      "সূত্রসমূহ (N)" button and the citations unfold on tap. */
  const [openSources, setOpenSources] = useState<Record<number, boolean>>({});

  const enabled = prescription !== null;

  const ask = async () => {
    const question = input.trim();
    if (!question || !enabled || sending) return;
    setError(null);
    const next: ChatMessage[] = [
      ...messages,
      { role: "user", content: question },
    ];
    setMessages(next);
    setInput("");
    setSending(true);
    try {
      const res = await sendChat(next, {
        prescription: prescription as Prescription,
        report,
      });
      // Sources attach to this assistant message and render inside
      // its bubble — there is no separate sources box anymore.
      setMessages([
        ...next,
        {
          role: "assistant",
          content: res.answer,
          sources: res.sources ?? [],
        },
      ]);
    } catch (e) {
      setError("চ্যাট হয়নি। আবার চেষ্টা করুন।");
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6">
      <h2 className="font-display text-base font-bold text-mist">
        এই স্ক্যান নিয়ে জিজ্ঞেস করুন
      </h2>
      {!enabled ? (
        <p className="mt-2 text-sm text-fog">
          আগে প্রেসক্রিপশন স্ক্যান করুন — চ্যাট আপনার স্ক্যানের ফলাফল
          নিয়ে উত্তর দেবে।
        </p>
      ) : (
        <>
          {messages.length > 0 && (
            <div className="mt-4 space-y-3">
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className={`rounded-2xl px-4 py-3 text-sm ${
                    m.role === "user"
                      ? "ml-8 bg-brand-600 text-white"
                      : "mr-8 bg-white/5 text-mist"
                  }`}
                >
                  <p
                    className={`mb-1 text-xs font-semibold ${
                      m.role === "user" ? "text-brand-100" : "text-fog"
                    }`}
                  >
                    {m.role === "user" ? "আপনি" : "RxSentinel"}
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
                      <div className="mt-3 border-t border-white/10 pt-2 text-xs text-fog">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenSources((prev) => ({
                              ...prev,
                              [i]: !prev[i],
                            }))
                          }
                          aria-expanded={Boolean(openSources[i])}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-fog transition hover:border-accent/40 hover:text-mist"
                        >
                          সূত্রসমূহ ({m.sources.length})
                          <span aria-hidden>{openSources[i] ? "▴" : "▾"}</span>
                        </button>
                        {openSources[i] && (
                          <ul className="mt-2 list-disc space-y-1 pl-5">
                            {m.sources.map((s, j) => (
                              <li key={`${s.id}-${j}`} className="break-words">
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
                <p className="text-sm italic text-fog">ভাবছি…</p>
              )}
            </div>
          )}
          {error && (
            <p className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300 ring-1 ring-red-500/30">
              {error}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") ask();
              }}
              placeholder="এই রিপোর্ট নিয়ে জিজ্ঞেস করুন…"
              aria-label="এই স্ক্যান নিয়ে জিজ্ঞেস করুন"
              className="min-h-12 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-mist placeholder:text-fog focus:border-accent focus:bg-white/10 focus:outline-none"
            />
            <button
              type="button"
              onClick={ask}
              disabled={sending || !input.trim()}
              className="min-h-12 rounded-xl bg-accent px-5 text-sm font-semibold text-[#04211c] transition hover:bg-accent/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-fog"
            >
              পাঠান
            </button>
          </div>
        </>
      )}
    </section>
  );
}
