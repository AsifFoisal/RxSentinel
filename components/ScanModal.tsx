"use client";

import { useEffect } from "react";
import ScanExperience from "./ScanExperience";

/**
 * Scan modal — the landing's way into the app. Renders the same
 * <ScanExperience /> as /scan, inside a centred light panel on the
 * dark landing. The panel is light on purpose: the scan flow keeps
 * its own styling, the modal reads as the app surface inside the
 * landing.
 *
 * Closes via the X button, the backdrop, or Escape. Body scroll is
 * locked while open. The ScanProgressModal (z-50) stays above this
 * modal (z-40) — its z-index is unchanged. The modal root is
 * print-hide so printing from the modal prints only ReportPrintView.
 */
export default function ScanModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="print-hide fixed inset-0 z-40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="স্ক্যান"
    >
      {/* Backdrop — click closes. */}
      <button
        type="button"
        aria-label="বন্ধ করুন"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-ink-950/70 backdrop-blur-sm"
      />
      <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-4 shadow-lift sm:p-6">
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-full border border-ink-200 bg-white px-4 text-sm font-medium text-ink-700 transition hover:bg-ink-100"
          >
            ✕ বন্ধ করুন
          </button>
        </div>
        <ScanExperience inModal />
      </div>
    </div>
  );
}
