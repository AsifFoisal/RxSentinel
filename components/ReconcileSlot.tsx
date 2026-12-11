"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { ScanList, ScanResponse } from "@/lib/api";
import { riskLabel } from "@/lib/bangla";
import { FileDrop, type FileDropHandle } from "@/components/file-drop";
import CameraCapture from "@/components/CameraCapture";

const RISK_BADGE: Record<string, string> = {
  Low: "bg-emerald-500/12 text-emerald-300 ring-emerald-500/35",
  Warning: "bg-amber-500/12 text-amber-300 ring-amber-500/35",
  Unknown: "bg-slate-500/12 text-slate-300 ring-slate-500/35",
  High: "bg-red-500/12 text-red-300 ring-red-500/35",
};

interface ReconcileSlotProps {
  /** "Prescription" or "Dispensed medicines". */
  title: string;
  /** Fixed list this slot scans as — never changes. */
  list: ScanList;
  /** Latest scan result for this slot, or null. Demos load a scan
  with report: null — handled gracefully (count, no risk badge). */
  scan: ScanResponse | null;
  scanning: boolean;
  /** Bump to clear the FileDrop rows (demo load, slot clear). */
  resetKey: number;
  /** A file was dropped or a photo taken — the page starts the scan. */
  onScanStart: (file: File, source: "file" | "camera") => void;
  onClear: () => void;
}

export default function ReconcileSlot({
  title,
  list,
  scan,
  scanning,
  resetKey,
  onScanStart,
  onClear,
}: ReconcileSlotProps) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const fileDropRef = useRef<FileDropHandle | null>(null);

  // Simulated uploader: drives the progress callback and resolves in
  // ~2 s with wobbling speed (same helper as ScanForm). The scan
  // starts automatically once a file is dropped; this only drives
  // the row's progress animation.
  const uploadWithProgress = (_file: File, progress: (p: number) => void) => {
    return new Promise<void>((resolve) => {
      let p = 0;
      let last = performance.now();
      const tick = (now: number) => {
        const dt = now - last;
        last = now;
        const t = now / 1000;
        const speed =
          0.55 + 0.45 * Math.abs(Math.sin(t * 2.1)) + Math.random() * 0.15;
        p += (dt / 2000) * speed;
        if (p >= 1) {
          progress(1);
          resolve();
        } else {
          progress(p);
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    });
  };

  // Demo loads and clears come from the page — empty the FileDrop
  // rows so a stale file does not linger next to the new result.
  useEffect(() => {
    fileDropRef.current?.clear();
  }, [resetKey]);

  // First file is the one to scan; dropping starts the scan at once
  // — there is no Scan button.
  const handleFilesChange = (files: File[]) => {
    const next = files[0] ?? null;
    if (next) onScanStart(next, "file");
  };

  // A captured photo replaces whatever was dropped: one photo to scan.
  const handleCameraCapture = (captured: File) => {
    fileDropRef.current?.clear();
    onScanStart(captured, "camera");
  };

  const handleClear = () => {
    fileDropRef.current?.clear();
    onClear();
  };

  const medicines = scan?.prescription.medicines ?? [];
  const riskLevel = scan?.report?.risk_level;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`theme-card flex flex-col p-4 ${
        scan ? "border-accent/30 bg-accent/[0.045]" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2.5 font-display text-base font-bold text-mist">
          <span
            className={`h-2 w-2 rounded-full ${
              scan
                ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,.8)]"
                : "bg-white/25"
            }`}
            aria-hidden
          />
          {title}
        </h3>
        {scan && (
          <button
            type="button"
            onClick={handleClear}
            disabled={scanning}
            className="min-h-9 rounded-full border border-white/12 px-3 py-1.5 text-xs font-semibold text-fog transition hover:border-accent/40 hover:bg-white/5 hover:text-mist disabled:cursor-not-allowed disabled:opacity-50"
          >
            ↺ আবার স্ক্যান
          </button>
        )}
      </div>

      {/* Scan status: risk badge once scanned (never for demos —
          their report is null), plus the medicine count. */}
      {scan && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {riskLevel && (
            <motion.span
              key={riskLevel}
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${RISK_BADGE[riskLevel] ?? RISK_BADGE.Unknown}`}
            >
              ঝুঁকি: {riskLabel(riskLevel)}
            </motion.span>
          )}
          <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-fog ring-1 ring-white/10">
            {medicines.length}টি ওষুধ
          </span>
        </div>
      )}

      {medicines.length > 0 && (
        <ul className="mt-3 space-y-1">
          {medicines.map((med, i) => (
            <li
              key={`${med.brand ?? med.generic ?? "med"}-${i}`}
              className="flex items-baseline justify-between gap-3 rounded-lg bg-white/[0.04] px-3 py-2 text-sm"
            >
              <span className="font-medium text-mist">
                {med.brand ?? med.generic ?? "অজানা ওষুধ"}
              </span>
              <span className="shrink-0 font-grotesk text-xs text-fog">
                {med.strength_parts?.join(" + ") ??
                  (med.strength_mg != null ? `${med.strength_mg} mg` : "—")}
                {med.doses_per_day != null
                  ? ` · দিনে ${med.doses_per_day} বার`
                  : ""}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4">
        <FileDrop
          ref={fileDropRef}
          maxSize={10 * 1024 * 1024}
          upload={(file, progress) => uploadWithProgress(file, progress)}
          onFilesChange={handleFilesChange}
        />
      </div>

      <button
        type="button"
        onClick={() => setCameraOpen(true)}
        disabled={scanning}
        className="theme-btn-ghost mt-3 min-h-12 w-full rounded-xl"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z" />
          <path d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z" />
        </svg>
        ছবি তুলুন
      </button>

      <CameraCapture
        open={cameraOpen}
        scanning={scanning}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
      />

      <p className="mt-auto pt-3 text-[0.7rem] leading-relaxed text-fog/70">
        {list === "prescription" ? "প্রেসক্রিপশন" : "দেওয়া ওষুধ"} হিসেবে
        স্ক্যান হবে — ছবি দিলেই নিজে থেকে শুরু।
      </p>
    </motion.section>
  );
}
