"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ApiError,
  reconcile,
  scanImage,
  type Medicine,
  type ReconcileReport,
  type ReconcileRow,
  type ReconcileRowStatus,
  type ScanList,
  type ScanResponse,
} from "@/lib/api";
import { RECONCILE_STATUS_BN, reconcileRowNote } from "@/lib/bangla";
import ReconcileSlot from "@/components/ReconcileSlot";
import ScanProgressModal from "@/components/ScanProgressModal";

type Side = "prescription" | "dispensed";
type ScanSource = "file" | "camera";

/* Status palette on the night background: a tinted chip + a dot. Each
   chip carries its Bangla label too, so colour is never the only cue. */
const STATUS_CHIP: Record<ReconcileRowStatus, { chip: string; dot: string }> = {
  matched: {
    chip: "bg-emerald-500/12 text-emerald-300 ring-emerald-500/35",
    dot: "bg-emerald-400",
  },
  substituted: {
    chip: "bg-amber-500/12 text-amber-300 ring-amber-500/35",
    dot: "bg-amber-400",
  },
  wrong_strength: {
    chip: "bg-orange-500/12 text-orange-300 ring-orange-500/35",
    dot: "bg-orange-400",
  },
  missing: {
    chip: "bg-red-500/12 text-red-300 ring-red-500/35",
    dot: "bg-red-400",
  },
  extra: {
    chip: "bg-violet-500/12 text-violet-300 ring-violet-500/35",
    dot: "bg-violet-400",
  },
};

const STATUS_LABEL: Record<ReconcileRowStatus, string> = RECONCILE_STATUS_BN;

const SUMMARY_CHIPS: {
  key: keyof NonNullable<ReconcileReport["summary"]>;
  label: string;
  tone: string;
}[] = [
  { key: "matched", label: "মিলেছে", tone: "text-emerald-300 ring-emerald-500/35" },
  { key: "substituted", label: "বদলি", tone: "text-amber-300 ring-amber-500/35" },
  { key: "missing", label: "পাওয়া যায়নি", tone: "text-red-300 ring-red-500/35" },
  { key: "extra", label: "অতিরিক্ত", tone: "text-violet-300 ring-violet-500/35" },
  { key: "wrong_strength", label: "ভুল মাত্রা", tone: "text-orange-300 ring-orange-500/35" },
];

function medName(med: Medicine | null): string {
  return med?.brand ?? med?.generic ?? "অজানা ওষুধ";
}

function medDetail(med: Medicine | null): string {
  if (!med) return "";
  const strength =
    med.strength_parts?.join(" + ") ??
    (med.strength_mg != null ? `${med.strength_mg} mg` : "—");
  return `${med.generic ?? ""}${med.generic ? " · " : ""}${strength}${med.doses_per_day != null ? ` · দিনে ${med.doses_per_day} বার` : ""}`;
}

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
};

export default function ReconcilePage() {
  const [prescriptionScan, setPrescriptionScan] =
    useState<ScanResponse | null>(null);
  const [dispensedScan, setDispensedScan] = useState<ScanResponse | null>(null);
  const [prescriptionScanning, setPrescriptionScanning] = useState(false);
  const [dispensedScanning, setDispensedScanning] = useState(false);
  const [prescriptionSource, setPrescriptionSource] =
    useState<ScanSource>("file");
  const [dispensedSource, setDispensedSource] = useState<ScanSource>("file");
  const [scanStep, setScanStep] = useState(0);
  const [report, setReport] = useState<ReconcileReport | null>(null);
  const [reconciling, setReconciling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prescriptionResetKey, setPrescriptionResetKey] = useState(0);
  const [dispensedResetKey, setDispensedResetKey] = useState(0);

  // Key of the last pair reconciled — guards against calling the
  // API twice for the same pair of results.
  const lastReconciledKey = useRef<string | null>(null);
  const stepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (stepTimer.current) clearTimeout(stepTimer.current);
      if (doneTimer.current) clearTimeout(doneTimer.current);
    };
  }, []);

  const runScan = async (side: Side, file: File, source: ScanSource) => {
    const list: ScanList =
      side === "prescription" ? "prescription" : "dispensed";
    const setScanning =
      side === "prescription"
        ? setPrescriptionScanning
        : setDispensedScanning;
    const setSource =
      side === "prescription" ? setPrescriptionSource : setDispensedSource;
    const setScan =
      side === "prescription" ? setPrescriptionScan : setDispensedScan;
    setScanning(true);
    setSource(source);
    setScanStep(0);
    setError(null);
    // The scan is one request; the steps show its phases. The second
    // step appears after a short beat so the state is visible even on
    // a fast scan — it never delays the result itself.
    stepTimer.current = setTimeout(() => setScanStep(1), 1200);
    try {
      const result = await scanImage(file, list);
      if (stepTimer.current) clearTimeout(stepTimer.current);
      setScanStep(2);
      setScan(result);
      // Let the "Done" step show briefly before the modal closes.
      await new Promise<void>((resolve) => {
        doneTimer.current = setTimeout(() => resolve(), 800);
      });
    } catch (e) {
      setScan(null);
      setError(
        e instanceof ApiError
          ? e.message
          : "স্ক্যান হয়নি। ব্যাকএন্ড চলছে কি না দেখে আবার চেষ্টা করুন।",
      );
    } finally {
      if (stepTimer.current) clearTimeout(stepTimer.current);
      if (doneTimer.current) clearTimeout(doneTimer.current);
      setScanning(false);
    }
  };

  const handleScanStart = (side: Side) => (file: File, source: ScanSource) => {
    if (
      (side === "prescription" && prescriptionScanning) ||
      (side === "dispensed" && dispensedScanning)
    ) {
      return;
    }
    void runScan(side, file, source);
  };

  const handleClear = (side: Side) => () => {
    if (side === "prescription") {
      setPrescriptionScan(null);
      setPrescriptionResetKey((k) => k + 1);
    } else {
      setDispensedScan(null);
      setDispensedResetKey((k) => k + 1);
    }
  };

  // When both slots have results, reconcile once per pair. Demos go
  // through this same path (their scans carry report: null).
  useEffect(() => {
    if (!prescriptionScan || !dispensedScan) {
      setReport(null);
      lastReconciledKey.current = null;
      return;
    }
    const key = JSON.stringify([
      prescriptionScan.prescription,
      dispensedScan.prescription,
    ]);
    if (key === lastReconciledKey.current) return;
    lastReconciledKey.current = key;
    let cancelled = false;
    setReconciling(true);
    setError(null);
    void reconcile(prescriptionScan.prescription, dispensedScan.prescription)
      .then((result) => {
        if (!cancelled) setReport(result);
      })
      .catch((e) => {
        if (cancelled) return;
        // A failed reconcile must not block a retry with new scans.
        lastReconciledKey.current = null;
        setReport(null);
        setError(
          e instanceof ApiError
            ? e.message
            : "তুলনা হয়নি। ব্যাকএন্ড চলছে কি না দেখে আবার চেষ্টা করুন।",
        );
      })
      .finally(() => {
        if (!cancelled) setReconciling(false);
      });
    return () => {
      cancelled = true;
    };
  }, [prescriptionScan, dispensedScan]);

  // File-path scans show the progress modal; camera-path scans show
  // the CameraCapture laser instead — never both at once.
  const fileScanRunning =
    (prescriptionScanning && prescriptionSource === "file") ||
    (dispensedScanning && dispensedSource === "file");

  const summary = report?.summary;
  const allMatched = report?.status === "all_matched";
  const bothScanned = Boolean(prescriptionScan && dispensedScan);

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* ---------- Hero ----------
          The landing's opening move: a faint oversized numeral behind
          the copy, an accent tag, one accented clause in the headline
          and a muted sub. Left-aligned on desktop, centred on phones —
          the same rhythm as /scan. */}
      <motion.div
        {...fadeUp}
        className="relative overflow-hidden pt-4 pb-1 text-center sm:pt-8 sm:text-left"
      >
        <span className="theme-ghost" aria-hidden>
          00
        </span>
        <div className="relative z-10">
          <div className="theme-tag">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            প্রেসক্রিপশন বনাম দেওয়া ওষুধ
          </div>
          <h1 className="mx-auto mt-5 max-w-none font-display text-[clamp(1.15rem,6vw,3rem)] font-bold leading-[1.15] tracking-tight text-mist whitespace-nowrap sm:mx-0">
            যা লেখা ছিল,{" "}
            <span className="theme-hl whitespace-nowrap">তা-ই কি পেয়েছেন?</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-fog sm:mx-0">
            একদিকে প্রেসক্রিপশন, অন্যদিকে দেওয়া ওষুধের প্যাকেট স্ক্যান
            করুন। RxSentinel মিলিয়ে দেখবে — মিলেছে, বদলি, ভুল মাত্রা,
            পাওয়া যায়নি, নাকি অতিরিক্ত।
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3 sm:justify-start">
            <a href="#recon-step-1" className="theme-btn-solid">
              দুই পাশের ছবি দিন
            </a>
          </div>
        </div>
      </motion.div>

      {/* ---------- Step 1 · scan both sides ---------- */}
      <motion.section
        {...fadeUp}
        transition={{ ...fadeUp.transition, delay: 0.06 }}
        aria-labelledby="recon-step-1"
        className="theme-card p-4 sm:p-6"
      >
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 font-grotesk text-sm font-bold leading-none text-accent ring-1 ring-accent/35">
            01
          </span>
          <div className="min-w-0">
            <h2
              id="recon-step-1"
              className="font-display text-lg font-bold leading-tight text-mist"
            >
              দুই পাশের <span className="theme-hl">ছবি দিন</span>
            </h2>
            <p className="mt-0.5 text-xs text-fog">
              ছবি দিলেই স্ক্যান নিজে থেকে শুরু হবে।
            </p>
          </div>
          <span
            className={`ml-auto rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
              bothScanned
                ? "bg-emerald-500/12 text-emerald-300 ring-emerald-500/35"
                : "bg-white/[0.06] text-fog ring-white/10"
            }`}
          >
            {bothScanned
              ? "দুই দিক প্রস্তুত"
              : `${prescriptionScan ? 1 : 0} / 2 স্ক্যান হয়েছে`}
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <ReconcileSlot
            title="প্রেসক্রিপশন"
            list="prescription"
            scan={prescriptionScan}
            scanning={prescriptionScanning}
            resetKey={prescriptionResetKey}
            onScanStart={handleScanStart("prescription")}
            onClear={handleClear("prescription")}
          />
          <ReconcileSlot
            title="দেওয়া ওষুধ"
            list="dispensed"
            scan={dispensedScan}
            scanning={dispensedScanning}
            resetKey={dispensedResetKey}
            onScanStart={handleScanStart("dispensed")}
            onClear={handleClear("dispensed")}
          />
        </div>

      </motion.section>

      {/* Scan progress modal — file-drop scans only. The camera path
          shows its own laser animation instead. */}
      <ScanProgressModal open={fileScanRunning} step={scanStep} />

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      {reconciling && (
        <p
          aria-live="polite"
          className="flex items-center justify-center gap-2 text-center text-sm text-fog"
        >
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/15 border-t-accent" />
          দুই তালিকা মেলানো হচ্ছে…
        </p>
      )}

      {/* ---------- Step 2 · comparison ---------- */}
      <AnimatePresence>
        {report && (
          <motion.section
            key="reconcile-report"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 font-grotesk text-sm font-bold leading-none text-accent ring-1 ring-accent/35">
                02
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold leading-tight text-mist">
                  তুলনার <span className="theme-hl">ফলাফল</span>
                </h2>
                <p className="mt-0.5 text-xs text-fog">
                  সারি ধরে ধরে যা লেখা ছিল আর যা দেওয়া হয়েছে।
                </p>
              </div>
            </div>

            {/* Verdict — the landing's `.result` card: a tinted gradient
                from the verdict colour, one matching hairline, and the
                status word set in grotesk at the far end. */}
            <div
              className={`flex flex-wrap items-start gap-4 rounded-2xl border p-5 sm:p-6 ${
                allMatched
                  ? "border-emerald-400/35 bg-gradient-to-br from-emerald-500/[0.12] via-white/[0.03] to-transparent"
                  : "border-amber-400/35 bg-gradient-to-br from-amber-500/[0.12] via-white/[0.03] to-transparent"
              }`}
            >
              <span className="text-2xl leading-none" aria-hidden>
                {allMatched ? "✅" : "⚠️"}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-lg font-bold leading-snug text-mist">
                  {allMatched
                    ? "সব মিলেছে — যা লেখা ছিল, তা-ই দেওয়া হয়েছে।"
                    : "খেয়াল করুন — খাওয়ার আগে নিচের সারিগুলো দেখে নিন।"}
                </h3>
                {summary && summary.dose_differences > 0 && (
                  <p className="mt-1 text-sm text-fog">
                    {summary.dose_differences} সারিতে দিনে মাত্রার সংখ্যা
                    লেখার চেয়ে আলাদা।
                  </p>
                )}
              </div>
              <span
                className={`rounded-full px-3 py-1.5 font-grotesk text-xs font-bold tracking-wider ring-1 ${
                  allMatched
                    ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/35"
                    : "bg-amber-500/15 text-amber-300 ring-amber-500/35"
                }`}
              >
                {allMatched ? "MATCHED" : "CHECK"}
              </span>
            </div>

            {/* Summary chips */}
            {summary && (
              <div className="flex flex-wrap gap-2">
                {SUMMARY_CHIPS.map(({ key, label, tone }) => (
                  <span
                    key={key}
                    className={`rounded-full bg-white/[0.04] px-3 py-1.5 text-xs font-semibold ring-1 ${tone}`}
                  >
                    {label}{" "}
                    <b className="font-grotesk text-mist">
                      {summary[key] as number}
                    </b>
                  </span>
                ))}
              </div>
            )}

            {/* One row per medicine */}
            <ul className="space-y-3">
              {report.rows.map((row: ReconcileRow, i: number) => {
                const tone = STATUS_CHIP[row.status];
                return (
                  <motion.li
                    key={`${row.status}-${medName(row.prescribed)}-${medName(row.dispensed)}-${i}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.35,
                      delay: i * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="theme-card p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${tone.chip}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${tone.dot}`}
                          aria-hidden
                        />
                        {STATUS_LABEL[row.status]}
                      </span>
                      {row.dose_difference && (
                        <span className="rounded-full bg-white/[0.06] px-3 py-1 text-xs font-medium text-fog ring-1 ring-white/10">
                          দিনে মাত্রা আলাদা
                        </span>
                      )}
                      {row.unverified && (
                        <span className="rounded-full bg-amber-500/12 px-3 py-1 text-xs font-medium text-amber-300 ring-1 ring-amber-500/30">
                          উপাদান যাচাই করা যায়নি — নিজে দেখে নিন
                        </span>
                      )}
                    </div>

                    <div className="relative mt-3 grid gap-3 text-sm sm:grid-cols-2">
                      {/* divider between the two sides */}
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-white/10 to-transparent sm:block"
                      />
                      <div>
                        <p className="font-grotesk text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-fog/70">
                          লেখা ছিল
                        </p>
                        <p className="mt-1 font-medium text-mist">
                          {row.prescribed ? medName(row.prescribed) : "—"}
                        </p>
                        {row.prescribed && (
                          <p className="text-xs text-fog">
                            {medDetail(row.prescribed)}
                          </p>
                        )}
                      </div>
                      <div className="sm:pl-4">
                        <p className="font-grotesk text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-fog/70">
                          দেওয়া হয়েছে
                        </p>
                        <p className="mt-1 font-medium text-mist">
                          {row.dispensed ? medName(row.dispensed) : "—"}
                        </p>
                        {row.dispensed && (
                          <p className="text-xs text-fog">
                            {medDetail(row.dispensed)}
                          </p>
                        )}
                      </div>
                    </div>

                    <p className="mt-3 border-t border-white/[0.08] pt-3 text-sm leading-relaxed text-fog">
                      {reconcileRowNote(row)}
                    </p>
                  </motion.li>
                );
              })}
            </ul>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
