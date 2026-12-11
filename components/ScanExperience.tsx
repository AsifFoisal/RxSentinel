"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ApiError,
  scanBatch,
  scanImage,
  type Prescription,
  type ReaderMode,
  type SafetyReport,
  type ScanList,
  type ScanResponse,
} from "@/lib/api";
import ScanForm from "@/components/ScanForm";
import ScanProgressModal from "@/components/ScanProgressModal";
import ResultsView from "@/components/ResultsView";
import ReportPrintView from "@/components/ReportPrintView";
import ChatPanel from "@/components/ChatPanel";

/**
 * `compact` / `inModal` render the same flow for an embedded surface
 * (the landing's capsule modal): the page hero, the chat and the
 * phone-only fixed bottom bar are left out, and the spacing tightens.
 *
 * `surface="capsule"` is the landing capsule's upload step: only the
 * drop zone + camera button, and the result is handed to the host
 * (`onResult`) instead of being rendered inline — the landing opens
 * its own results modal for it.
 *
 * `onScanStateChange` lets the host know a scan is in flight — the
 * capsule refuses to close mid-scan.
 */
export default function ScanExperience({
  compact = false,
  inModal = false,
  surface,
  onScanStateChange,
  onResult,
}: {
  compact?: boolean;
  inModal?: boolean;
  surface?: "capsule";
  onScanStateChange?: (scanning: boolean) => void;
  onResult?: (scan: ScanResponse) => void;
} = {}) {
  const embedded = compact || inModal || surface === "capsule";
  const capsule = surface === "capsule";
  const [files, setFiles] = useState<File[]>([]);
  const [list, setList] = useState<ScanList>("prescription");
  // Reader mode: "auto" (OCR first, AI fallback) or "llm" (AI only).
  // The default is LLM-only: it won the Dec 1 A/B test on the Seclo
  // strip (1–5 s, exact result) while Auto was slower and still
  // showed only the generic.
  const [reader, setReader] = useState<ReaderMode>("llm");
  const [scanning, setScanning] = useState(false);
  // Which path started the current scan: the camera path shows its
  // own laser animation instead of the ScanProgressModal.
  const [scanSource, setScanSource] = useState<"file" | "camera">("file");
  const [scanStep, setScanStep] = useState(0);
  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bumped after a capsule scan hands its result off, so the upload
  // area starts empty next time the capsule opens.
  const [formReset, setFormReset] = useState(0);
  // Key of the file the latest scan ran for, so re-dropping the same
  // file does not scan it twice. Cleared when the file is removed.
  const autoScannedKey = useRef<string | null>(null);
  // A batch of files dropped while a scan is running — scanned when
  // it finishes.
  const pendingFileRef = useRef<File[] | null>(null);
  const fileKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;
  const filesKey = (fs: File[]) => fs.map(fileKey).join("|");
  const stepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (stepTimer.current) clearTimeout(stepTimer.current);
      if (doneTimer.current) clearTimeout(doneTimer.current);
    };
  }, []);

  const onScan = async (
    filesOverride?: File[],
    source: "file" | "camera" = "file",
    listOverride?: ScanList,
    readerOverride?: ReaderMode,
  ) => {
    const target = filesOverride ?? files;
    if (target.length === 0 || scanning) return;
    setScanning(true);
    onScanStateChange?.(true);
    setScanSource(source);
    setScanStep(0);
    setError(null);
    // The scan is one request; the steps show its phases. The second
    // step appears after a short beat so the state is visible even on
    // a fast scan — it never delays the result itself. A batch stays
    // on the "reading" step until the request returns: advancing
    // after 1.2 s would claim the checking phase while images are
    // still being read.
    if (target.length <= 1) {
      stepTimer.current = setTimeout(() => setScanStep(1), 1200);
    }
    let finished: ScanResponse | null = null;
    try {
      const result =
        target.length === 1
          ? await scanImage(target[0], listOverride ?? list, {
              reader: readerOverride ?? reader,
            })
          : await scanBatch(target, listOverride ?? list, {
              reader: readerOverride ?? reader,
            });
      if (stepTimer.current) clearTimeout(stepTimer.current);
      setScanStep(2);
      setScan(result);
      finished = result;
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
      onScanStateChange?.(false);
      // Capsule surface: hand the result to the host after the scan
      // flag clears, so its close/open calls are not blocked as
      // "scan in flight". The host shows the report in its own modal.
      if (capsule && finished) {
        setFiles([]);
        autoScannedKey.current = null;
        setFormReset((n) => n + 1);
        onResult?.(finished);
      }
    }
  };

  // Files just dropped: the batch scan starts at once, unless this
  // exact set was already scanned (re-dropping it does nothing) or a
  // scan is running (it waits its turn, see the effect below).
  const handleFileDrop = (dropped: File[]) => {
    setFiles(dropped);
    if (dropped.length === 0) {
      autoScannedKey.current = null;
      return;
    }
    const k = filesKey(dropped);
    if (k === autoScannedKey.current && !error) return;
    if (scanning) {
      pendingFileRef.current = dropped;
      return;
    }
    autoScannedKey.current = k;
    void onScan(dropped, "file");
  };

  // Files dropped mid-scan start once the running scan finishes.
  useEffect(() => {
    if (!scanning && pendingFileRef.current) {
      const f = pendingFileRef.current;
      pendingFileRef.current = null;
      handleFileDrop(f);
    }
  }, [scanning, handleFileDrop]);

  const handleFileChange = (next: File[]) => {
    setFiles(next);
    if (next.length === 0) autoScannedKey.current = null;
  };

  // Flipping the list re-scans the selected files with the new list —
  // with no Scan button this is the only way to switch it after a scan.
  const handleListChange = (next: ScanList) => {
    if (next === list || files.length === 0 || scanning) return;
    setList(next);
    autoScannedKey.current = filesKey(files);
    void onScan(files, "file", next);
  };

  // Flipping the reader mode re-scans the selected files with the new
  // mode — same as flipping the list. That is the A/B test: scan once
  // on অটো, flip to শুধু AI, and compare the two results. With no
  // files yet the choice still sticks, so the mode can be picked
  // before uploading — the next scan uses it.
  const handleReaderChange = (next: ReaderMode) => {
    if (next === reader || scanning) return;
    setReader(next);
    if (files.length === 0) return;
    autoScannedKey.current = filesKey(files);
    void onScan(files, "file", undefined, next);
  };

  // A photo just taken with the camera: it becomes the selected file
  // and the scan starts at once, on the camera path (laser view).
  const handleCameraCapture = (captured: File) => {
    setFiles([captured]);
    autoScannedKey.current = fileKey(captured);
    void onScan([captured], "camera");
  };

  // The report is a browser print now (real Bangla) — the user picks
  // "Save as PDF" in the print dialog.
  const printReport = () => {
    window.print();
  };

  const prescription: Prescription | null = scan?.prescription ?? null;
  const report: SafetyReport | null = scan?.report ?? null;

  return (
    <div className={embedded ? "space-y-4" : "space-y-8"}>
      {/* Hero — the page's own intro; the capsule modal has a header. */}
      {!embedded && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="print-hide pt-2 text-center sm:pt-4"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            ওষুধের নিরাপত্তা যাচাই
          </p>
          <h1 className="mx-auto mt-3 max-w-2xl font-display text-3xl font-bold leading-tight tracking-tight text-mist sm:text-4xl">
            প্রেসক্রিপশন যাচাই করুন কয়েক সেকেন্ডে
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-base text-fog">
            প্রেসক্রিপশন বা ওষুধের প্যাকেটের ছবি দিন। RxSentinel ওষুধগুলো
            পড়ে মিথস্ক্রিয়া, একই উপাদান, মাত্রা ও মেয়াদ যাচাই করবে।
          </p>
        </motion.div>
      )}

      <div className="print-hide">
        <ScanForm
          onFileChange={handleFileChange}
          list={list}
          onListChange={handleListChange}
          scanning={scanning}
          onScan={handleFileDrop}
          onCameraCapture={handleCameraCapture}
          reader={reader}
          onReaderChange={handleReaderChange}
          minimal={capsule}
          resetSignal={formReset}
        />
      </div>

      {/* Scan progress modal — file-drop scans only. The camera path
          shows its own laser animation instead. */}
      <ScanProgressModal
        open={scanning && scanSource === "file"}
        step={scanStep}
        detail={
          files.length > 1
            ? `${files.length}টি ছবি একসাথে যাচাই করা হচ্ছে`
            : undefined
        }
      />

      {error && (
        <p
          role="alert"
          className="print-hide rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300 ring-1 ring-red-500/30"
        >
          {error}
        </p>
      )}

      <AnimatePresence>
        {scan && !capsule && (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="print-hide"
          >
            <ResultsView
              prescription={scan.prescription}
              report={scan.report}
              onPrintReport={printReport}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Print-only Bangla report — hidden on screen. The capsule
          surface prints from the landing's own results modal. */}
      {scan && !capsule && (
        <ReportPrintView
          prescription={scan.prescription}
          report={scan.report}
        />
      )}

      {!embedded && (
        <div className="print-hide">
          <ChatPanel prescription={prescription} report={report} />
        </div>
      )}

      {/* Sticky bottom action bar — phones only, app-like. The scan
          starts automatically on drop or capture, so this is only the
          PDF print now. */}
      {!embedded && (
        <div className="print-hide fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0b1220]/95 pb-safe backdrop-blur-md md:hidden">
          <div className="px-4 py-3">
            <button
              type="button"
              onClick={printReport}
              disabled={!scan?.report}
              className="min-h-12 w-full rounded-xl bg-accent text-sm font-semibold text-[#04211c] shadow-soft transition hover:bg-accent/90 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-fog"
            >
              PDF ডাউনলোড
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
