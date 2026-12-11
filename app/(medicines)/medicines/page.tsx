"use client";

/**
 * /medicines — the public medicine directory.
 *
 * Search over the same MongoDB the scan engine uses (brand / generic /
 * ingredient / company, brand-name hits ranked first), results in a
 * table, and a detail drawer with the generic monograph pulled from
 * our database. Prices are the dated dataset snapshot — labelled as
 * such everywhere — with MedEx linked for the current price.
 *
 * Everything is read-only; no auth. The API caps each search tier, so
 * the page paginates 25 rows at a time.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ApiError,
  getMedicineDetail,
  searchMedicines,
  type MedicineDetail,
  type MedicineRow,
  type MedicineSearchResponse,
} from "@/lib/api";

const PAGE_SIZE = 25;

const MONOGRAPH_LABELS: [string, string][] = [
  ["indications", "কীসের জন্য"],
  ["dosage_administration", "ডোজ ও ব্যবহার"],
  ["side_effects", "পার্শ্বপ্রতিক্রিয়া"],
  ["interaction", "ইন্টারঅ্যাকশন"],
  ["pregnancy_lactation", "গর্ভাবস্থা ও স্তন্যদান"],
  ["precautions_warnings", "সতর্কতা"],
  ["storage_conditions", "সংরক্ষণ"],
  ["therapeutic_class", "থেরাপিউটিক ক্লাস"],
];

const fmtPrice = (row: MedicineRow) =>
  row.price_bdt == null ? "—" : `৳ ${row.price_bdt}`;

function strengthText(row: MedicineRow): string {
  if (row.strength_parts.length > 0) return row.strength_parts.join(" + ");
  return "—";
}

export default function MedicinesPage() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<MedicineSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<MedicineDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  /* Debounce typing -> one request per pause. */
  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebounced(query.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(id);
  }, [query]);

  const load = useCallback(async (q: string, p: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await searchMedicines(q, p, PAGE_SIZE);
      setData(res);
    } catch (e) {
      setData(null);
      setError(
        e instanceof ApiError && e.status === 503
          ? "মেডিসিন ডাটাবেজ এখন পাওয়া যাচ্ছে না — একটু পরে আবার চেষ্টা করুন।"
          : "খোঁজা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(debounced, page);
  }, [debounced, page, load]);

  /* "/" focuses the search box (like a directory site). */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Detail drawer: load the brand + monograph on selection. */
  useEffect(() => {
    if (!selected) {
      setDetail(null);
      return;
    }
    // Always open the drawer at the top — a long monograph from the
    // previously viewed medicine must not leave it mid-scroll.
    if (drawerRef.current) drawerRef.current.scrollTop = 0;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    (async () => {
      try {
        const res = await getMedicineDetail(selected);
        if (!cancelled) setDetail(res);
      } catch {
        if (!cancelled) {
          setDetail(null);
          setDetailError("এই ওষুধের বিস্তারিত তথ্য আনা যায়নি।");
        }
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-6">
      {/* ---------- Hero ---------- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden pt-2 pb-1 sm:pt-6"
      >
        <span className="theme-ghost" aria-hidden>
          Rx
        </span>
        <div className="relative z-10">
          <div className="theme-tag">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            মেডিসিন ডাটাবেজ
          </div>
          <h1 className="mt-4 max-w-2xl font-display text-3xl font-bold leading-[1.15] tracking-tight text-mist sm:text-4xl">
            আপনার ওষুধটি{" "}
            <span className="theme-hl">খুঁজে নিন</span>
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-fog sm:text-base">
            ব্র্যান্ড, জেনেরিক, উপাদান বা কোম্পানি দিয়ে খুঁজুন। প্রতিটি
            ফলাফলে শক্তি, উপাদান ও ডাটাবেজে থাকা দাম — আর বিস্তারিত
            মোনোগ্রাফ দেখতে সারিতে ক্লিক করুন।
          </p>
        </div>
      </motion.div>

      {/* ---------- Search ---------- */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="theme-card p-4 sm:p-5"
      >
        <label htmlFor="medicine-search" className="sr-only">
          ওষুধ খুঁজুন
        </label>
        <div className="relative">
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-fog"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              className="h-5 w-5"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </span>
          <input
            ref={inputRef}
            id="medicine-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="যেমন: Napa, Paracetamol, Beximco…"
            autoComplete="off"
            className="min-h-14 w-full rounded-2xl border border-white/12 bg-white/[0.05] pr-28 pl-12 text-base text-mist placeholder:text-fog focus:border-accent/60 focus:bg-white/[0.07] focus:outline-none"
          />
          <div className="absolute top-1/2 right-3 flex -translate-y-1/2 items-center gap-2">
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                aria-label="খোঁজা মুছুন"
                className="flex h-8 w-8 items-center justify-center rounded-full text-fog transition hover:bg-white/10 hover:text-mist"
              >
                ✕
              </button>
            )}
            <kbd className="hidden rounded-md border border-white/15 bg-white/[0.06] px-2 py-1 font-grotesk text-[11px] text-fog sm:block">
              /
            </kbd>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fog">
          <span>
            {loading
              ? "খোঁজা হচ্ছে…"
              : data
                ? `${data.total.toLocaleString("bn-BD")}টি ফলাফল`
                : "—"}
            {debounced ? ` — “${debounced}”` : ""}
          </span>
          <span className="text-fog/70">
            দাম ডাটাসেটের স্ন্যাপশট ({data?.items[0]?.price_as_of || "2026-08-21"})
            — লাইভ নয়; MedEx লিংকে বর্তমান দাম দেখুন।
          </span>
        </div>
      </motion.section>

      {/* ---------- Error ---------- */}
      {error && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300 ring-1 ring-red-500/30">
          {error}
        </p>
      )}

      {/* ---------- Table ---------- */}
      <section className="theme-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wide text-fog">
                <th className="px-4 py-3 font-semibold">ওষুধ</th>
                <th className="px-4 py-3 font-semibold">জেনেরিক</th>
                <th className="px-4 py-3 font-semibold">উপাদান</th>
                <th className="px-4 py-3 font-semibold">শক্তি</th>
                <th className="px-4 py-3 font-semibold">কোম্পানি</th>
                <th className="px-4 py-3 text-right font-semibold">দাম*</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={`sk-${i}`} className="border-b border-white/5">
                    {Array.from({ length: 6 }).map((__, j) => (
                      <td key={j} className="px-4 py-4">
                        <span className="block h-3 w-full max-w-[160px] animate-pulse rounded bg-white/10" />
                      </td>
                    ))}
                  </tr>
                ))}
              {!loading &&
                data?.items.map((row, i) => (
                  <motion.tr
                    key={`${row.brand}-${row.strength_parts.join("-")}-${i}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setSelected(row.brand)}
                    className="cursor-pointer border-b border-white/5 transition hover:bg-white/[0.05]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-mist">{row.brand}</p>
                      <p className="text-xs text-fog">
                        {row.dosage_form || "—"}
                        {row.medicine_type ? ` · ${row.medicine_type}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-mist/90">{row.generic || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex max-w-[260px] flex-wrap gap-1">
                        {row.ingredients.length === 0 && (
                          <span className="text-fog">—</span>
                        )}
                        {row.ingredients.slice(0, 3).map((ing) => (
                          <span
                            key={ing}
                            className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] text-fog ring-1 ring-white/10"
                          >
                            {ing}
                          </span>
                        ))}
                        {row.ingredients.length > 3 && (
                          <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] text-accent ring-1 ring-accent/25">
                            +{row.ingredients.length - 3}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-grotesk text-xs text-mist/90">
                      {strengthText(row)}
                    </td>
                    <td className="px-4 py-3 text-xs text-fog">{row.company || "—"}</td>
                    <td className="px-4 py-3 text-right font-grotesk text-sm text-mist">
                      {fmtPrice(row)}
                    </td>
                  </motion.tr>
                ))}
            </tbody>
          </table>
        </div>

        {!loading && data && data.items.length === 0 && (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-base font-bold text-mist">
              কিছু পাওয়া যায়নি
            </p>
            <p className="mt-1 text-sm text-fog">
              “{debounced}” নামে কোনো ওষুধ আমাদের ডাটাবেজে নেই। বানান দেখে
              নিন, অথবা জেনেরিক নাম (যেমন Paracetamol) দিয়ে খুঁজুন।
            </p>
          </div>
        )}

        {/* Pagination */}
        {!loading && data && data.total > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs text-fog">
            <span>
              পৃষ্ঠা {page} / {totalPages}
              {data.capped
                ? " — প্রথম ৫০০টি মিল দেখানো হচ্ছে, নির্দিষ্ট নাম লিখুন"
                : ""}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="theme-btn-ghost min-h-9 rounded-full px-4 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ← আগের
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="theme-btn-ghost min-h-9 rounded-full px-4 disabled:cursor-not-allowed disabled:opacity-40"
              >
                পরের →
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="text-xs text-fog/70">
        * দাম ডাটাসেটের স্ন্যাপশট — কখনো লাইভ দাম নয়। বর্তমান দাম ও
        স্টকের জন্য MedEx লিংক দেখুন। তথ্য শুধু জানার জন্য; চিকিৎসা ঠিক
        করেন ডাক্তার, ওষুধ দেন ফার্মাসিস্ট।
      </p>

      {/* ---------- Detail drawer ---------- */}
      <AnimatePresence>
        {selected && (
          <motion.div
            key="detail-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-6"
            onClick={() => setSelected(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`${selected} — বিস্তারিত`}
          >
            <motion.div
              ref={drawerRef}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-white/12 bg-[#0b1220]/97 p-5 shadow-2xl sm:rounded-3xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-accent">
                    ওষুধের তথ্য
                  </p>
                  <h2 className="mt-1 truncate font-display text-xl font-bold text-mist sm:text-2xl">
                    {selected}
                  </h2>
                  {detail?.medicine && (
                    <p className="mt-1 text-sm text-fog">
                      {detail.medicine.generic || "—"}
                      {detail.medicine.company
                        ? ` · ${detail.medicine.company}`
                        : ""}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="বন্ধ করুন"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fog transition hover:bg-white/10 hover:text-mist"
                >
                  ✕
                </button>
              </div>

              {detailLoading && (
                <div className="mt-6 space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <span
                      key={i}
                      className="block h-4 w-full animate-pulse rounded bg-white/10"
                    />
                  ))}
                </div>
              )}

              {detailError && (
                <p className="mt-6 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300 ring-1 ring-red-500/30">
                  {detailError}
                </p>
              )}

              {!detailLoading && detail && !detail.found && (
                <p className="mt-6 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200 ring-1 ring-amber-500/25">
                  ডাটাবেজে এই ব্র্যান্ডের আলাদা প্রোফাইল নেই।
                </p>
              )}

              {!detailLoading && detail?.found && detail.medicine && (
                <>
                  <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      ["শক্তি", strengthText(detail.medicine)],
                      ["ফর্ম", detail.medicine.dosage_form || "—"],
                      ["দাম*", fmtPrice(detail.medicine)],
                      ["স্ন্যাপশট", detail.medicine.price_as_of || "—"],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-white/8"
                      >
                        <dt className="text-[11px] text-fog">{label}</dt>
                        <dd className="mt-0.5 truncate text-sm font-semibold text-mist">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {detail.medicine.ingredients.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {detail.medicine.ingredients.map((ing) => (
                        <span
                          key={ing}
                          className="rounded-full bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent ring-1 ring-accent/25"
                        >
                          {ing}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-5 space-y-4">
                    {MONOGRAPH_LABELS.map(([key, label]) => {
                      const text = detail.monograph?.[key];
                      if (!text) return null;
                      return (
                        <div key={key}>
                          <h3 className="font-display text-sm font-bold text-mist">
                            {label}
                          </h3>
                          <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-fog">
                            {text}
                          </p>
                        </div>
                      );
                    })}
                    {Object.keys(detail.monograph ?? {}).length === 0 && (
                      <p className="text-sm text-fog">
                        এই ওষুধের মোনোগ্রাফ আমাদের ডাটাবেজে নেই।
                      </p>
                    )}
                  </div>

                  {detail.medicine.medex_url && (
                    <a
                      href={detail.medicine.medex_url}
                      target="_blank"
                      rel="noreferrer"
                      className="theme-btn-solid mt-6"
                    >
                      MedEx-এ বর্তমান দাম দেখুন ↗
                    </a>
                  )}

                  {detail.disclaimer && (
                    <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-relaxed text-fog/80">
                      {detail.disclaimer}
                    </p>
                  )}
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
