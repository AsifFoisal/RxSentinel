"use client";

/**
 * /disease — "is this medicine right for this disease?"
 *
 * Step 1: state the disease (Bangla or English).
 * Step 2: give the medicine(s) — typed names, or a photo the vision
 *         reader turns into names.
 * Step 3: the backend grounds each medicine in our database monograph
 *         (`indications`), the LLM weighs the evidence, and the page
 *         shows a per-medicine verdict with reasons and a clear
 *         disclaimer. "No mention in indications" is worded as missing
 *         evidence — never as "this medicine is wrong".
 */

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ApiError,
  checkDisease,
  type DiseaseResult,
  type DiseaseVerdict,
} from "@/lib/api";

const VERDICT_STYLE: Record<
  DiseaseVerdict,
  { label: string; badge: string; ring: string }
> = {
  suitable: {
    label: "উপযুক্ত",
    badge: "bg-emerald-500/15 text-emerald-300",
    ring: "ring-emerald-500/35",
  },
  partial: {
    label: "আংশিক",
    badge: "bg-amber-500/15 text-amber-300",
    ring: "ring-amber-500/35",
  },
  not_indicated: {
    label: "ইন্ডিকেশনে নেই",
    badge: "bg-red-500/15 text-red-300",
    ring: "ring-red-500/35",
  },
  unknown: {
    label: "তথ্য নেই",
    badge: "bg-slate-500/15 text-slate-300",
    ring: "ring-slate-500/35",
  },
};

const EXAMPLES = ["গ্যাস্ট্রিক আলসার", "উচ্চ রক্তচাপ", "টাইপ ২ ডায়াবেটিস", "জ্বর"];

export default function DiseaseCheckPage() {
  const [disease, setDisease] = useState("");
  const [names, setNames] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DiseaseResult | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const submit = async () => {
    const d = disease.trim();
    if (!d || loading) return;
    if (!names.trim() && !image) {
      setError("ওষুধের নাম লিখুন, অথবা একটি ছবি দিন (যেকোনো একটি)।");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await checkDisease({
        disease: d,
        medicines: names,
        image,
      });
      setResult(res);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 422
          ? e.message
          : e instanceof ApiError && e.status === 503
            ? "সেবা এখন ব্যস্ত — একটু পরে আবার চেষ্টা করুন।"
            : "যাচাই করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden pt-2 pb-1 sm:pt-6"
      >
        <span className="theme-ghost" aria-hidden>
          Ai
        </span>
        <div className="relative z-10">
          <div className="theme-tag">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            রোগ অনুযায়ী যাচাই
          </div>
          <h1 className="mt-4 max-w-2xl font-display text-3xl font-bold leading-[1.15] tracking-tight text-mist sm:text-4xl">
            আপনার রোগের জন্য{" "}
            <span className="theme-hl">ওষুধটি কি ঠিক?</span>
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-fog sm:text-base">
            রোগের নাম বলুন, ওষুধের নাম লিখুন বা প্যাকেটের ছবি দিন। আমরা
            আমাদের মেডিসিন ডাটাবেজের ইন্ডিকেশন দেখে বলব — ওষুধটি এই রোগের
            জন্য উপযুক্ত, আংশিক, নাকি তথ্য নেই।
          </p>
        </div>
      </motion.div>

      {/* Form */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="theme-card space-y-5 p-4 sm:p-6"
      >
        <div>
          <label
            htmlFor="disease"
            className="text-xs font-semibold uppercase tracking-wide text-fog"
          >
            ১ · রোগের নাম
          </label>
          <input
            id="disease"
            type="text"
            value={disease}
            onChange={(e) => setDisease(e.target.value)}
            placeholder="যেমন: গ্যাস্ট্রিক আলসার / peptic ulcer"
            className="mt-2 min-h-13 w-full rounded-2xl border border-white/12 bg-white/[0.05] px-4 text-base text-mist placeholder:text-fog focus:border-accent/60 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setDisease(ex)}
                className="rounded-full border border-white/12 px-3 py-1 text-xs text-fog transition hover:border-accent/40 hover:text-mist"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="names"
              className="text-xs font-semibold uppercase tracking-wide text-fog"
            >
              ২ · ওষুধের নাম (প্রতি লাইনে একটি)
            </label>
            <textarea
              id="names"
              value={names}
              onChange={(e) => {
                setNames(e.target.value);
                if (e.target.value.trim()) {
                  setImage(null);
                  if (fileRef.current) fileRef.current.value = "";
                }
              }}
              rows={4}
              placeholder={"Seclo\nNapa"}
              className="mt-2 w-full rounded-2xl border border-white/12 bg-white/[0.05] px-4 py-3 text-base text-mist placeholder:text-fog focus:border-accent/60 focus:outline-none"
            />
          </div>
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-fog">
              অথবা · প্যাকেটের ছবি
            </span>
            <label className="mt-2 flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 text-center text-sm text-fog transition hover:border-accent/50 hover:text-mist">
              <span className="text-2xl" aria-hidden>
                📷
              </span>
              {image ? (
                <span className="font-medium text-mist">{image.name}</span>
              ) : (
                <span>ছবি বেছে নিন (JPG/PNG)</span>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setImage(f);
                  if (f) setNames("");
                }}
              />
            </label>
            <p className="mt-1.5 text-[11px] leading-relaxed text-fog/70">
              ছবি দিলে AI ওষুধের নাম পড়ে নেবে — একই সময়ে নাম লেখা ও ছবি
              দুটোই লাগবে না।
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={submit}
          disabled={loading || !disease.trim() || (!names.trim() && !image)}
          className="theme-btn-solid min-h-12 w-full justify-center disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {loading ? "যাচাই করা হচ্ছে…" : "যাচাই করুন"}
        </button>

        {error && (
          <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300 ring-1 ring-red-500/30">
            {error}
          </p>
        )}
      </motion.section>

      {/* Result */}
      <AnimatePresence>
        {result && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="theme-card p-5 sm:p-6"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`rounded-full px-3 py-1.5 font-display text-sm font-bold ring-1 ${
                  VERDICT_STYLE[result.verdict].badge
                } ${VERDICT_STYLE[result.verdict].ring}`}
              >
                সামগ্রিক: {VERDICT_STYLE[result.verdict].label}
              </span>
              <span className="text-xs text-fog">
                রোগ: <span className="font-semibold text-mist">{result.disease}</span>
              </span>
              <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-fog ring-1 ring-white/10">
                {result.ai ? "AI + ডাটাবেজ" : "ডাটাবেজ"}
              </span>
            </div>
            {result.summary && (
              <p className="mt-3 text-sm leading-relaxed text-mist">
                {result.summary}
              </p>
            )}

            <ul className="mt-4 space-y-2.5">
              {result.items.map((item, i) => (
                <motion.li
                  key={`${item.medicine}-${i}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: i * 0.05 }}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-sm font-bold text-mist">
                      {item.medicine}
                    </p>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${
                        VERDICT_STYLE[item.verdict]?.badge ??
                        VERDICT_STYLE.unknown.badge
                      } ${VERDICT_STYLE[item.verdict]?.ring ?? VERDICT_STYLE.unknown.ring}`}
                    >
                      {VERDICT_STYLE[item.verdict]?.label ??
                        VERDICT_STYLE.unknown.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-fog">
                    {item.reason}
                  </p>
                </motion.li>
              ))}
            </ul>

            {result.disclaimer && (
              <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-relaxed text-fog/80">
                {result.disclaimer}
              </p>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
