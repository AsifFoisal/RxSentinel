"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { ScanList, ReaderMode } from "@/lib/api";
import { FileDrop, type FileDropHandle } from "@/components/file-drop";
import CameraCapture from "@/components/CameraCapture";

interface ScanFormProps {
  onFileChange: (files: File[]) => void;
  list: ScanList;
  onListChange: (list: ScanList) => void;
  scanning: boolean;
  /** Files just dropped — the batch scan starts automatically. */
  onScan: (files: File[]) => void;
  /** A photo just taken with the camera — starts a scan immediately. */
  onCameraCapture: (file: File) => void;
  /** Reader mode: "auto" (OCR first, AI fallback) or "llm" (AI only).
      Flipping it re-scans, so the two can be compared on one image. */
  reader: ReaderMode;
  onReaderChange: (next: ReaderMode) => void;
  /** Upload only: just the drop zone and the camera button. Used by
      the landing capsule, which keeps the reader/list choice out of
      the way — the scan there uses the defaults. */
  minimal?: boolean;
  /** Bumping this clears the dropper — the capsule resets its upload
      area once a scan's result has been handed off. */
  resetSignal?: number;
}

export default function ScanForm({
  onFileChange,
  list,
  onListChange,
  scanning,
  onScan,
  onCameraCapture,
  reader,
  onReaderChange,
  minimal = false,
  resetSignal = 0,
}: ScanFormProps) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const fileDropRef = useRef<FileDropHandle | null>(null);

  // The capsule clears its drop zone after a scan so reopening it
  // starts on a clean upload area, not the previous file's row.
  useEffect(() => {
    if (resetSignal > 0) fileDropRef.current?.clear();
  }, [resetSignal]);

  // Simulated uploader: drives the progress callback and resolves in
  // ~2 s with wobbling speed. The scan starts automatically once a
  // file is dropped; this only drives the row's progress animation.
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

  // Every dropped file is scanned, as one batch — the first file is
  // no longer the only one. Dropping files starts the scan at once;
  // there is no Scan button.
  const handleFilesChange = (files: File[]) => {
    onFileChange(files);
    if (files.length > 0) onScan(files);
  };

  // A captured photo replaces whatever was dropped: one photo to scan.
  const handleCameraCapture = (captured: File) => {
    fileDropRef.current?.clear();
    onCameraCapture(captured);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={
        minimal
          ? "rounded-2xl border border-white/10 bg-white/[0.04] p-3 shadow-soft sm:p-4"
          : "rounded-2xl border border-white/10 bg-white/[0.04] p-4 shadow-soft sm:p-6"
      }
    >
      {/* Reader mode first: pick it before uploading, so the first
          scan already uses the chosen reader. Hidden in the capsule's
          upload-only surface — that scan uses the default reader. */}
      {!minimal && (
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-fog">
            পড়ার ধরন
          </span>
          <div
            role="group"
            aria-label="পড়ার ধরন"
            className="mt-2 flex rounded-full bg-white/5 p-1"
          >
            {(
              [
                ["auto", "অটো"],
                ["llm", "শুধু AI"],
              ] as [ReaderMode, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={reader === value}
                disabled={scanning}
                onClick={() => onReaderChange(value)}
                className={`min-h-11 flex-1 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition sm:flex-none disabled:cursor-not-allowed disabled:opacity-50 ${
                  reader === value
                    ? "bg-accent text-[#04211c] shadow-soft"
                    : "text-fog hover:text-mist"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-fog">
            {reader === "auto"
              ? "OCR আগে পড়বে, দরকার হলে AI — ছাপা লেখায় দ্রুত"
              : "AI সরাসরি সব পড়বে — হাতের লেখায় ভালো, একটু ধীর হতে পারে"}
          </p>
        </div>
      )}

      <FileDrop
        ref={fileDropRef}
        maxSize={10 * 1024 * 1024}
        upload={(file, progress) => uploadWithProgress(file, progress)}
        onFilesChange={handleFilesChange}
      />

      <button
        type="button"
        onClick={() => setCameraOpen(true)}
        disabled={scanning}
        className={
          minimal
            ? "mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-semibold text-mist transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
            : "mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-semibold text-mist transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
        }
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

      {!minimal && (
        <div className="mt-5">
          <span className="text-xs font-semibold uppercase tracking-wide text-fog">
            এই ছবিটি কীসের?
          </span>
          <div
            role="group"
            aria-label="ছবির ধরন"
            className="mt-2 flex rounded-full bg-white/5 p-1"
          >
            {(
              [
                ["prescription", "প্রেসক্রিপশন"],
                ["dispensed", "দেওয়া ওষুধ"],
              ] as [ScanList, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={list === value}
                disabled={scanning}
                onClick={() => onListChange(value)}
                className={`min-h-11 flex-1 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition sm:flex-none disabled:cursor-not-allowed disabled:opacity-50 ${
                  list === value
                    ? "bg-accent text-[#04211c] shadow-soft"
                    : "text-fog hover:text-mist"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </motion.section>
  );
}
