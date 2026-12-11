"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";

const STEPS = ["ছবি পড়া হচ্ছে", "মিথস্ক্রিয়া যাচাই করা হচ্ছে", "শেষ"];

interface ScanProgressModalProps {
  open: boolean;
  step: number;
  /** Line under the title — e.g. how many images a batch is reading. */
  detail?: string;
}

/**
 * Scan progress modal — replaces the old inline scanning state.
 * A dimmed, blurred backdrop covers the page and blocks interaction
 * while a scan runs. The modal has no buttons and cannot be
 * dismissed mid-scan; it closes on its own when the scan finishes
 * (success or error).
 */
export default function ScanProgressModal({
  open,
  step,
  detail,
}: ScanProgressModalProps) {
  // Lock body scroll while the modal is open so the page behind it
  // cannot be scrolled on phones.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open ]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="স্ক্যান চলছে"
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0b1220] p-6 shadow-lift"
            aria-live="polite"
          >
            <div className="flex items-center gap-4">
              <motion.span
                aria-hidden="true"
                className="block h-10 w-10 shrink-0 rounded-full border-[3px] border-white/10 border-t-accent"
                animate={{ rotate: 360 }}
                transition={{
                  repeat: Infinity,
                  duration: 0.9,
                  ease: "linear",
                }}
              />
              <div>
                <h2 className="font-display text-lg font-bold text-mist">
                  প্রেসক্রিপশন স্ক্যান হচ্ছে
                </h2>
                <p className="text-sm text-fog">
                  {detail ?? "ছবি পড়ে নিরাপত্তা যাচাই করা হচ্ছে।"}
                </p>
              </div>
            </div>

            {/* Animated progress bar — fills as the steps advance. */}
            <div
              className="mt-5 h-2 overflow-hidden rounded-full bg-white/10"
              aria-hidden="true"
            >
              <motion.div
                className="h-full rounded-full bg-accent"
                initial={false}
                animate={{
                  width: `${((Math.min(step, STEPS.length - 1) + 1) / STEPS.length) * 100}%`,
                }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>

            <ol className="mt-5 flex flex-col gap-3">
              {STEPS.map((label, i) => (
                <li key={label} className="flex items-center gap-3 text-sm">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-grotesk text-xs font-semibold leading-none ${
                      i < step
                        ? "bg-brand-600 text-white"
                        : i === step
                          ? "bg-accent/15 text-accent"
                          : "bg-white/10 text-fog"
                    }`}
                  >
                    {/* Space Grotesk digits sit ~1px high in their em box
                        and the ✓ glyph ~2px high, so each gets its own
                        nudge. (Measured against the rendered discs.) */}
                    <span
                      className={
                        i < step
                          ? "translate-y-[2px]"
                          : "translate-y-[0.5px]"
                      }
                    >
                      {i < step ? "✓" : i + 1}
                    </span>
                  </span>
                  <span
                    className={
                      i === step
                        ? "font-semibold text-mist"
                        : "text-fog"
                    }
                  >
                    {label}
                    {i === step && i < STEPS.length - 1 ? "…" : ""}
                  </span>
                </li>
              ))}
            </ol>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
