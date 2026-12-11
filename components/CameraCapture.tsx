"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

type Phase = "preview" | "scanning";

interface CameraCaptureProps {
  open: boolean;
  /** True while the scan request triggered by a capture is running. */
  scanning: boolean;
  onClose: () => void;
  /** Called once, with the captured JPEG, as soon as the photo is taken. */
  onCapture: (file: File) => void;
}

function cameraErrorMessage(err: unknown): string {
  if (typeof err === "object" && err !== null && "name" in err) {
    const name = (err as { name?: string }).name;
    if (name === "NotAllowedError" || name === "SecurityError") {
      return "ক্যামেরার অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংসে ক্যামেরার অনুমতি দিন, অথবা ফাইল আপলোড করুন।";
    }
    if (name === "NotFoundError" || name === "OverconstrainedError") {
      return "এই ডিভাইসে ক্যামেরা পাওয়া যায়নি। ফাইল আপলোড করুন।";
    }
    if (name === "NotReadableError") {
      return "ক্যামেরা অন্য অ্যাপ ব্যবহার করছে। সেটি বন্ধ করে আবার চেষ্টা করুন।";
    }
  }
  return "ক্যামেরা চালু করা যায়নি। ফাইল আপলোড করুন।";
}

/**
 * Camera capture modal. Live preview first; after the photo is taken
 * it switches to a "scanning" view — the captured still with a laser
 * sweep on top — while the scan request runs. That laser IS the
 * progress UI for the camera path (the ScanProgressModal stays
 * hidden), and the modal is not dismissible mid-scan. All media
 * tracks are stopped when the modal closes or unmounts, so the
 * camera is never left running.
 */
export default function CameraCapture({
  open,
  scanning,
  onClose,
  onCapture,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stillUrlRef = useRef<string | null>(null);
  const sawScanningRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [phase, setPhase] = useState<Phase>("preview");
  const [stillUrl, setStillUrl] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  // Lock body scroll while the modal is open, like ScanProgressModal.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open ]);

  // Start the camera when the modal opens; stop it when it closes.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPhase("preview");
    setError(null);
    setReady(false);
    sawScanningRef.current = false;

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setError(
            "এই ব্রাউজারে ক্যামেরা চলে না। ফাইল আপলোড করুন।",
          );
        }
        return;
      }
      // Prefer the rear camera on phones; fall back to any camera.
      const tries: MediaStreamConstraints[] = [
        { video: { facingMode: { ideal: "environment" } }, audio: false },
        { video: true, audio: false },
      ];
      for (const constraints of tries) {
        try {
          const stream =
            await navigator.mediaDevices.getUserMedia(constraints);
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            await videoRef.current.play().catch(() => undefined);
          }
          return;
        } catch (err) {
          const name = (err as { name?: string })?.name;
          if (
            name === "NotAllowedError" ||
            name === "SecurityError" ||
            name === "NotReadableError"
          ) {
            // Permission denied or camera busy — retrying will not help.
            if (!cancelled) setError(cameraErrorMessage(err));
            return;
          }
          // NotFoundError / OverconstrainedError: try the next set of
          // constraints (plain "any camera").
        }
      }
      if (!cancelled) {
        setError("এই ডিভাইসে ক্যামেরা পাওয়া যায়নি। ফাইল আপলোড করুন।");
      }
    };
    void start();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, stopStream]);

  // Drop the captured still when the modal closes.
  useEffect(() => {
    if (!open) {
      if (stillUrlRef.current) {
        URL.revokeObjectURL(stillUrlRef.current);
        stillUrlRef.current = null;
      }
      setStillUrl(null);
    }
  }, [open ]);

  // Close on its own when the scan this capture started finishes
  // (success or error). The ref guards the race between the capture
  // and the parent's `scanning` flag turning true: only close once a
  // scan was actually seen running.
  useEffect(() => {
    if (scanning) {
      sawScanningRef.current = true;
      return;
    }
    if (phase === "scanning" && sawScanningRef.current) {
      sawScanningRef.current = false;
      onCloseRef.current();
    }
  }, [scanning, phase]);

  const capture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth || phase !== "preview") return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("ছবি তোলা যায়নি। আবার চেষ্টা করুন।");
          return;
        }
        const file = new File([blob], `rxsentinel-photo-${Date.now()}.jpg`, {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
        const url = URL.createObjectURL(blob);
        stillUrlRef.current = url;
        setStillUrl(url);
        setPhase("scanning");
        // The still is all we need now — release the camera early.
        stopStream();
        onCapture(file);
      },
      "image/jpeg",
      0.92,
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={phase === "scanning" ? "ছবি স্ক্যান হচ্ছে" : "ছবি তুলুন"}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-lg overflow-hidden rounded-2xl bg-ink-950 shadow-lift ring-1 ring-white/10"
          >
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="font-display text-base font-bold text-white">
                {phase === "scanning" ? "ছবি স্ক্যান হচ্ছে" : "ছবি তুলুন"}
              </h2>
              {phase === "preview" && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ক্যামেরা বন্ধ করুন"
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-xl leading-none text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="relative aspect-[4/3] w-full overflow-hidden bg-black">
              {phase === "preview" ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={() => setReady(true)}
                    className="h-full w-full object-cover"
                  />
                  {!error && !ready && (
                    <p className="absolute inset-0 flex items-center justify-center text-sm text-white/70">
                      ক্যামেরা চালু হচ্ছে…
                    </p>
                  )}
                  {error && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-ink-950/90 px-6 text-center">
                      <p className="text-sm text-white/90">{error}</p>
                      <button
                        type="button"
                        onClick={onClose}
                        className="min-h-11 rounded-full bg-white px-5 text-sm font-semibold text-ink-900 transition hover:bg-ink-100"
                      >
                        ফাইলে ফিরে যান
                      </button>
                    </div>
                  )}
                </>
              ) : (
                stillUrl && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={stillUrl}
                      alt="তোলা ছবি"
                      className="h-full w-full object-contain"
                    />
                    {/* Subtle shimmer over the still. */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 animate-camera-shimmer bg-gradient-to-b from-brand-400/25 via-transparent to-brand-400/25"
                    />
                    {/* Laser line sweeping top to bottom, looping. */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 h-16 animate-camera-laser"
                    >
                      <div className="h-full bg-gradient-to-b from-transparent via-brand-400/30 to-transparent" />
                      <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-brand-300 shadow-[0_0_18px_6px_rgba(45,212,191,0.55)]" />
                    </div>
                    {/* Corner brackets. */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-3 h-8 w-8 rounded-tl-lg border-l-4 border-t-4 border-brand-400"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 top-3 h-8 w-8 rounded-tr-lg border-r-4 border-t-4 border-brand-400"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-3 left-3 h-8 w-8 rounded-bl-lg border-b-4 border-l-4 border-brand-400"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-3 right-3 h-8 w-8 rounded-br-lg border-b-4 border-r-4 border-brand-400"
                    />
                  </>
                )
              )}
            </div>

            {phase === "preview" ? (
              <div className="flex flex-col items-center gap-2 px-4 py-4">
                <button
                  type="button"
                  onClick={capture}
                  disabled={!ready || !!error}
                  aria-label="ছবি তুলুন"
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-white ring-4 ring-white/30 transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="block h-12 w-12 rounded-full bg-white ring-2 ring-ink-300" />
                </button>
                <p className="text-xs text-white/60">
                  প্রেসক্রিপশন বা প্যাকেট ফ্রেমে রেখে ট্যাপ করুন। মেয়াদ
                  দেখতে EXP লেখা অংশও তুলুন।
                </p>
              </div>
            ) : (
              <div
                className="flex items-center justify-center gap-2 px-4 py-4"
                aria-live="polite"
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-brand-400" />
                <p className="text-sm text-white/80">
                  স্ক্যান হচ্ছে… ওষুধগুলো পড়ে নিরাপত্তা যাচাই করা হচ্ছে।
                </p>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
