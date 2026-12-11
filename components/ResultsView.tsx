"use client";

import { motion } from "framer-motion";
import type { Prescription, SafetyReport } from "@/lib/api";
import FindingsAccordion from "./FindingsAccordion";
import {
  autoDetectedLabel,
  confirmationReason,
  coverageFootnote,
  DISCLAIMER_BN,
  doseSummaryLine,
  riskLabel,
} from "@/lib/bangla";

const RISK_STYLES: Record<string, { badge: string; hero: string }> = {
  Low: {
    badge: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
    hero: "from-emerald-500/15 to-transparent",
  },
  Warning: {
    badge: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
    hero: "from-amber-500/15 to-transparent",
  },
  Unknown: {
    badge: "bg-slate-500/15 text-slate-300 ring-slate-500/30",
    hero: "from-slate-500/15 to-transparent",
  },
  High: {
    badge: "bg-red-500/15 text-red-300 ring-red-500/30",
    hero: "from-red-500/15 to-transparent",
  },
};

function strengthOf(med: Prescription["medicines"][number]): string {
  if (med.strength_parts && med.strength_parts.length > 0)
    return med.strength_parts.join(" + ");
  if (med.strength_mg != null) return `${med.strength_mg} mg`;
  return "—";
}

export default function ResultsView({
  prescription,
  report,
  onPrintReport,
}: {
  prescription: Prescription;
  report: SafetyReport | null;
  onPrintReport: () => void;
}) {
  const coverage = coverageFootnote(report);
  const riskStyle = report
    ? (RISK_STYLES[report.risk_level] ?? RISK_STYLES.Unknown)
    : RISK_STYLES.Unknown;
  const autoLabel = autoDetectedLabel(prescription.source);

  return (
    <section className="space-y-6">
      {/* Risk hero card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className={`rounded-2xl border border-white/10 bg-white/[0.04] bg-gradient-to-b ${riskStyle.hero} p-5 sm:p-6`}
      >
        <div className="flex flex-wrap items-center gap-3">
          {report ? (
            <>
              <motion.span
                key={report.risk_level}
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 20 }}
                className={`rounded-full px-4 py-2 font-display text-base font-bold ring-1 ${riskStyle.badge}`}
              >
                ঝুঁকি: {riskLabel(report.risk_level)}
              </motion.span>
              {autoLabel && (
                <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-fog ring-1 ring-white/10">
                  {autoLabel}
                </span>
              )}
              <p className="w-full text-sm text-fog sm:w-auto">
                {report.medicines_checked}টির মধ্যে{" "}
                {report.medicines_resolved}টি ওষুধ চেনা গেছে
                {report.risk_level === "Low" &&
                  " — এই যাচাইয়ে কোনো সমস্যা পাওয়া যায়নি।"}
              </p>
            </>
          ) : (
            <p className="text-sm text-fog">
              কোনো ওষুধ নিশ্চিত হয়নি, তাই নিরাপত্তা যাচাই হয়নি।
            </p>
          )}
          <button
            type="button"
            onClick={onPrintReport}
            disabled={!report}
            className="ml-auto hidden min-h-11 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-[#04211c] transition hover:bg-accent/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-fog md:block"
          >
            PDF ডাউনলোড
          </button>
        </div>
      </motion.div>

      {/* Medicine cards */}
      <div>
        <h2 className="mb-3 font-display text-lg font-bold text-mist">
          ওষুধ
        </h2>
        {prescription.medicines.length === 0 ? (
          <div className="space-y-3">
            <p className="rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 text-sm text-fog">
              এই ছবি থেকে কোনো ওষুধের নাম পড়া যায়নি। ওষুধের নামসহ
              প্যাকেটের সামনের ছবি দিন — মেয়াদের তারিখ যাচাই করা হবে।
            </p>
            {(prescription.expiry || prescription.batch) && (
              <div className="rounded-2xl border border-accent/35 bg-accent/[0.08] px-5 py-4">
                <p className="font-display text-sm font-bold text-mist">
                  📅 এই ছবিতে পাওয়া তথ্য
                </p>
                <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  {prescription.expiry && (
                    <div className="flex gap-2">
                      <dt className="text-fog">মেয়াদ (EXP)</dt>
                      <dd className="font-semibold text-mist">
                        {prescription.expiry}
                      </dd>
                    </div>
                  )}
                  {prescription.batch && (
                    <div className="flex gap-2">
                      <dt className="text-fog">ব্যাচ</dt>
                      <dd className="font-semibold text-mist">
                        {prescription.batch}
                      </dd>
                    </div>
                  )}
                </dl>
                <p className="mt-2 text-xs leading-relaxed text-fog">
                  এই তারিখগুলো ওষুধের নামের সাথে স্ক্যান করলে মেয়াদ
                  যাচাই হয়ে রিপোর্টে দেখাবে।
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
          {(prescription.expiry || prescription.batch) && (
            <div className="mb-3 rounded-2xl border border-accent/35 bg-accent/[0.08] px-5 py-4">
              <p className="font-display text-sm font-bold text-mist">
                📅 এই ছবিতে পাওয়া তথ্য
              </p>
              <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                {prescription.expiry && (
                  <div className="flex gap-2">
                    <dt className="text-fog">মেয়াদ (EXP)</dt>
                    <dd className="font-semibold text-mist">
                      {prescription.expiry}
                    </dd>
                  </div>
                )}
                {prescription.batch && (
                  <div className="flex gap-2">
                    <dt className="text-fog">ব্যাচ</dt>
                    <dd className="font-semibold text-mist">
                      {prescription.batch}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            {prescription.medicines.map((med, i) => (
              <motion.article
                key={`${med.brand ?? med.generic ?? "med"}-${i}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.35,
                  delay: i * 0.06,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="w-full rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:w-[calc(50%-6px)] sm:p-5"
              >
                <h3 className="font-display text-base font-bold text-mist">
                  {med.brand ?? med.generic ?? "অজানা ওষুধ"}
                </h3>
                <p className="mt-0.5 text-sm text-fog">
                  {med.generic ??
                    (med.ingredients ? med.ingredients.join(" + ") : "—")}
                </p>
                {med.indications && (
                  <p className="mt-2 rounded-lg bg-accent/[0.08] px-3 py-2 text-xs leading-relaxed text-mist ring-1 ring-accent/25">
                    <span className="font-semibold text-accent">
                      কীসের জন্য:{" "}
                    </span>
                    {med.indications}
                  </p>
                )}
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  <div>
                    <dt className="text-xs text-fog">দিনে মাত্রা</dt>
                    <dd className="font-medium text-mist">
                      {med.doses_per_day ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-fog">শক্তি</dt>
                    <dd className="font-medium text-mist">
                      {strengthOf(med)}
                    </dd>
                  </div>
                  {med.expiry && (
                    <div>
                      <dt className="text-xs text-fog">মেয়াদ</dt>
                      <dd className="font-medium text-mist">{med.expiry}</dd>
                    </div>
                  )}
                  {med.batch && (
                    <div>
                      <dt className="text-xs text-fog">ব্যাচ</dt>
                      <dd className="font-medium text-mist">{med.batch}</dd>
                    </div>
                  )}
                </dl>
                <div className="mt-3">
                  {med.provenance === "web-unverified" ? (
                    <span className="inline-block rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300">
                      ওয়েব থেকে পাওয়া — ডাটাবেজে এখনো যাচাই হয়নি
                      {med.source && (
                        <>
                          {" "}
                          (
                          <a
                            href={med.source}
                            target="_blank"
                            rel="noreferrer"
                            className="underline"
                          >
                            সূত্র
                          </a>
                          )
                        </>
                      )}
                    </span>
                  ) : (
                    <span className="inline-block rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-fog">
                      ডাটাবেজ
                    </span>
                  )}
                </div>
              </motion.article>
            ))}
          </div>
          </>
        )}
      </div>

      {/* Needs confirmation */}
      {prescription.needs_confirmation.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
          <h2 className="font-display text-base font-bold text-amber-300">
            নিশ্চিত করা দরকার
          </h2>
          <p className="mt-1 text-sm text-amber-200/90">
            ছবি থেকে পড়া গেলেও এগুলো নিশ্চিত হয়নি — নিরাপত্তা যাচাইয়ে
            ধরা হয়নি।
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-amber-100">
            {prescription.needs_confirmation.map((item, i) => (
              <li key={`${item.brand ?? item.generic ?? "item"}-${i}`}>
                <span className="font-medium">
                  {item.brand ?? item.generic ?? "অজানা ওষুধ"}
                </span>
                {item.reason ? ` — ${confirmationReason(item.reason)}` : ""}
                {item.stated_generic
                  ? ` (লেখা জেনেরিক: ${item.stated_generic})`
                  : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Findings */}
      <div>
        <h2 className="mb-3 font-display text-lg font-bold text-mist">
          ফলাফল
        </h2>
        {report ? (
          <FindingsAccordion findings={report.findings} />
        ) : (
          <p className="text-sm text-fog">
            এই স্ক্যানের নিরাপত্তা যাচাই হয়নি।
          </p>
        )}
      </div>

      {/* Dose summary — one short line. */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-mist">
          মাত্রার সারসংক্ষেপ
        </h2>
        <p className="mt-2 text-sm text-fog">
          {doseSummaryLine(report)}
        </p>
      </div>

      {/* Coverage footnote */}
      {coverage && <p className="text-xs text-fog">{coverage}</p>}

      <p className="text-xs text-fog">{DISCLAIMER_BN}</p>
    </section>
  );
}
