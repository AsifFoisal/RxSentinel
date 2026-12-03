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
import { RECONCILE_DEMOS, type ReconcileDemo } from "@/lib/reconcile-demos";
import { RECONCILE_STATUS_BN, reconcileRowNote } from "@/lib/bangla";
import ReconcileSlot from "@/components/ReconcileSlot";
import ScanProgressModal from "@/components/ScanProgressModal";

type Side = "prescription" | "dispensed";
type ScanSource = "file" | "camera";

const STATUS_CHIP: Record<ReconcileRowStatus, string> = {
  matched: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  substituted: "bg-amber-100 text-amber-800 ring-amber-200",
  wrong_strength: "bg-orange-100 text-orange-800 ring-orange-200",
  missing: "bg-red-100 text-red-800 ring-red-200",
  extra: "bg-violet-100 text-violet-800 ring-violet-200",
};

const STATUS_LABEL: Record<ReconcileRowStatus, string> =
  RECONCILE_STATUS_BN;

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
  const [activeDemo, setActiveDemo] = useState<string | null>(null);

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
    setActiveDemo(null);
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
    setActiveDemo(null);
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

  const loadDemo = (demo: ReconcileDemo) => {
    setPrescriptionScan({ prescription: demo.prescription, report: null });
    setDispensedScan({ prescription: demo.dispensed, report: null });
    setPrescriptionResetKey((k) => k + 1);
    setDispensedResetKey((k) => k + 1);
    setError(null);
    setActiveDemo(demo.label);
  };

  // File-path scans show the progress modal; camera-path scans show
  // the CameraCapture laser instead — never both at once.
  const fileScanRunning =
    (prescriptionScanning && prescriptionSource === "file") ||
    (dispensedScanning && dispensedSource === "file");

  const summary = report?.summary;
  const allMatched = report?.status === "all_matched";

  return (
    <div className="space-y-8">
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="pt-2 text-center sm:pt-4"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
          প্রেসক্রিপশন বনাম দেওয়া ওষুধ
        </p>
        <h1 className="mx-auto mt-3 max-w-2xl font-display text-3xl font-bold leading-tight tracking-tight text-ink-900 sm:text-4xl">
          যা লেখা ছিল, তা-ই কি পেয়েছেন?
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-base text-ink-500">
          একদিকে প্রেসক্রিপশন, অন্যদিকে দেওয়া ওষুধের প্যাকেট স্ক্যান
          করুন। RxSentinel মিলিয়ে দেখবে — মিলেছে, বদলি, ভুল মাত্রা,
          পাওয়া যায়নি, নাকি অতিরিক্ত।
        </p>
      </motion.div>

      {/* Demo cases — one click, no images needed */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:p-6"
      >
        <h2 className="font-display text-base font-bold text-ink-900">
          ডেমো দেখুন
        </h2>
        <p className="mt-1 text-sm text-ink-500">
          ছবি লাগবে না — দুই দিকই লোড হয়ে তুলনা চলবে।
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          {RECONCILE_DEMOS.map((demo) => (
            <button
              key={demo.label}
              type="button"
              onClick={() => loadDemo(demo)}
              disabled={prescriptionScanning || dispensedScanning}
              aria-pressed={activeDemo === demo.label}
              className={`flex-1 rounded-xl border px-4 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                activeDemo === demo.label
                  ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600"
                  : "border-ink-200 bg-white hover:border-brand-600 hover:bg-brand-50/50"
              }`}
            >
              <span className="block text-sm font-semibold text-ink-900">
                {demo.label}
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-ink-500">
                {demo.description}
              </span>
            </button>
          ))}
        </div>
      </motion.div>

      {/* The two slots */}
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

      {/* Scan progress modal — file-drop scans only. The camera path
          shows its own laser animation instead. */}
      <ScanProgressModal open={fileScanRunning} step={scanStep} />

      {error && (
        <p
          role="alert"
          className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-100"
        >
          {error}
        </p>
      )}

      {reconciling && (
        <p aria-live="polite" className="text-center text-sm text-ink-500">
          দুই তালিকা মেলানো হচ্ছে…
        </p>
      )}

      <AnimatePresence>
        {report && (
          <motion.section
            key="reconcile-report"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >
            {/* Verdict */}
            <div
              className={`rounded-2xl border p-5 shadow-soft sm:p-6 ${
                allMatched
                  ? "border-emerald-200 bg-emerald-50"
                  : "border-amber-200 bg-amber-50"
              }`}
            >
              <h2 className="font-display text-lg font-bold text-ink-900">
                {allMatched
                  ? "সব মিলেছে — যা লেখা ছিল, তা-ই দেওয়া হয়েছে।"
                  : "খেয়াল করুন — খাওয়ার আগে নিচের সারিগুলো দেখে নিন।"}
              </h2>
              {summary && summary.dose_differences > 0 && (
                <p className="mt-1 text-sm text-ink-600">
                  {summary.dose_differences} সারিতে দিনে মাত্রার সংখ্যা
                  লেখার চেয়ে আলাদা।
                </p>
              )}
            </div>

            {/* Summary chips */}
            {summary && (
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["মিলেছে", summary.matched, "bg-emerald-100 text-emerald-800 ring-emerald-200"],
                    ["বদলি দেওয়া হয়েছে", summary.substituted, "bg-amber-100 text-amber-800 ring-amber-200"],
                    ["পাওয়া যায়নি", summary.missing, "bg-red-100 text-red-800 ring-red-200"],
                    ["অতিরিক্ত", summary.extra, "bg-violet-100 text-violet-800 ring-violet-200"],
                    ["ভুল মাত্রা", summary.wrong_strength, "bg-orange-100 text-orange-800 ring-orange-200"],
                  ] as const
                ).map(([label, count, classes]) => (
                  <span
                    key={label}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${classes}`}
                  >
                    {label} {count}
                  </span>
                ))}
              </div>
            )}

            {/* One row per medicine */}
            <div>
              <h2 className="mb-3 font-display text-lg font-bold text-ink-900">
                তুলনা
              </h2>
              <ul className="space-y-3">
                {report.rows.map((row: ReconcileRow, i: number) => (
                  <motion.li
                    key={`${row.status}-${medName(row.prescribed)}-${medName(row.dispensed)}-${i}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.35,
                      delay: i * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:p-5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${STATUS_CHIP[row.status]}`}
                      >
                        {STATUS_LABEL[row.status]}
                      </span>
                      {row.dose_difference && (
                        <span className="rounded-full bg-ink-100 px-3 py-1 text-xs font-medium text-ink-600">
                          দিনে মাত্রা আলাদা
                        </span>
                      )}
                      {row.unverified && (
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
                          উপাদান যাচাই করা যায়নি — নিজে দেখে নিন
                        </span>
                      )}
                    </div>
                    <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                          লেখা ছিল
                        </p>
                        <p className="mt-0.5 font-medium text-ink-900">
                          {row.prescribed ? medName(row.prescribed) : "—"}
                        </p>
                        {row.prescribed && (
                          <p className="text-ink-500">
                            {medDetail(row.prescribed)}
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                          দেওয়া হয়েছে
                        </p>
                        <p className="mt-0.5 font-medium text-ink-900">
                          {row.dispensed ? medName(row.dispensed) : "—"}
                        </p>
                        {row.dispensed && (
                          <p className="text-ink-500">
                            {medDetail(row.dispensed)}
                          </p>
                        )}
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-ink-600">
                      {reconcileRowNote(row)}
                    </p>
                  </motion.li>
                ))}
              </ul>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
