"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Finding } from "@/lib/api";
import { findingBangla, severityLabel } from "@/lib/bangla";

const SEVERITY_STYLES: Record<string, string> = {
  High: "bg-red-500/15 text-red-300",
  Major: "bg-red-500/15 text-red-300",
  Warning: "bg-amber-500/15 text-amber-300",
  Moderate: "bg-amber-500/15 text-amber-300",
  Minor: "bg-yellow-500/15 text-yellow-300",
  Unknown: "bg-slate-500/15 text-slate-300",
};

export function severityBadge(severity: string): string {
  return SEVERITY_STYLES[severity] ?? "bg-slate-500/15 text-slate-300";
}

export default function FindingsAccordion({
  findings,
}: {
  findings: Finding[];
}) {
  // Collapsed by default — the long English detail lives behind the
  // "বিস্তারিত দেখুন" expander.
  const [open, setOpen] = useState<number | null>(null);

  if (findings.length === 0) {
    return (
      <p className="rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 text-sm text-fog">
        কোনো ফলাফল নেই — এই স্ক্যানে কিছু পাওয়া যায়নি।
      </p>
    );
  }

  return (
    <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]">
      {findings.map((f, i) => {
        const isOpen = open === i;
        const b = findingBangla(f);
        return (
          <div key={`${f.code}-${i}`}>
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : i)}
              aria-expanded={isOpen}
              className="flex min-h-14 w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-white/5"
            >
              <span
                className={`mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${severityBadge(f.severity)}`}
              >
                {severityLabel(f.severity)}
              </span>
              <span className="flex-1">
                <span className="block text-sm font-semibold text-mist">
                  {b.headline}
                </span>
                <span className="mt-0.5 block text-sm text-fog">
                  {b.sentence}
                </span>
              </span>
              <span className="mt-1 shrink-0 text-xs font-medium whitespace-nowrap text-accent">
                {isOpen ? "বিস্তারিত লুকান" : "বিস্তারিত দেখুন"}
              </span>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="space-y-2 border-t border-white/10 px-4 py-4 text-sm text-fog">
                    <p>{f.detail}</p>
                    {f.management && (
                      <p>
                        <span className="font-medium text-mist">কী করবেন: </span>
                        {f.management}
                      </p>
                    )}
                    {f.action && (
                      <p>
                        <span className="font-medium text-mist">করণীয়: </span>
                        {f.action}
                      </p>
                    )}
                    {f.source && (
                      <p className="text-xs text-fog">
                        সূত্র:{" "}
                        <a
                          href={f.source}
                          target="_blank"
                          rel="noreferrer"
                          className="break-all text-accent underline"
                        >
                          {f.source}
                        </a>
                        {f.verified_via === "web" && " (ওয়েব থেকে যাচাই করা)"}
                        {f.mechanism_source &&
                          ` · তথ্যের উৎস: ${f.mechanism_source}`}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
