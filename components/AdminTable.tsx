"use client";

import { useState } from "react";
import {
  ApiError,
  approveMedicineRequest,
  rejectMedicineRequest,
  type MedicineRequest,
} from "@/lib/api";
import { formatBnDate, REQUEST_STATUS_BN } from "@/lib/bangla";

function formatDate(value?: string): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : formatBnDate(d);
}

function SourceCell({ req }: { req: MedicineRequest }) {
  return (
    <div>
      {req.source ? (
        <a
          href={req.source}
          target="_blank"
          rel="noreferrer"
          className="break-all text-sm text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
        >
          সূত্রের পাতা
        </a>
      ) : (
        <span className="text-sm text-fog/60">—</span>
      )}
      <span
        className={`mt-1.5 block w-fit rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
          req.source_verified
            ? "bg-emerald-500/12 text-emerald-300 ring-emerald-500/35"
            : "bg-amber-500/12 text-amber-300 ring-amber-500/35"
        }`}
      >
        {req.source_verified ? "সূত্র যাচাই হয়েছে" : "সূত্র যাচাই হয়নি"}
      </span>
    </div>
  );
}

export default function AdminTable({
  requests,
  password,
  onChanged,
}: {
  requests: MedicineRequest[];
  password: string;
  /** Called after an approve/reject so the parent reloads the list. */
  onChanged: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const approve = async (req: MedicineRequest) => {
    setError(null);
    setNotice(null);
    setBusyId(req.id);
    try {
      const res = await approveMedicineRequest(password, req.id);
      setNotice(`“${res.brand}” ডাটাবেজে যোগ করা হয়েছে।`);
      onChanged();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "অনুমোদন হয়নি। আবার চেষ্টা করুন।",
      );
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (req: MedicineRequest) => {
    if (!reason.trim()) {
      setError("বাতিলের কারণ দিন।");
      return;
    }
    setError(null);
    setNotice(null);
    setBusyId(req.id);
    try {
      await rejectMedicineRequest(password, req.id, reason.trim());
      setNotice(`“${req.brand}” বাতিল করা হয়েছে।`);
      setRejectingId(null);
      setReason("");
      onChanged();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "বাতিল হয়নি। আবার চেষ্টা করুন।",
      );
    } finally {
      setBusyId(null);
    }
  };

  if (requests.length === 0) {
    return (
      <p className="theme-card px-5 py-6 text-sm text-fog">
        এই ট্যাবে কোনো অনুরোধ নেই।
      </p>
    );
  }

  const actions = (req: MedicineRequest) =>
    req.status === "pending" ? (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={busyId === req.id}
          onClick={() => approve(req)}
          className="min-h-11 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-fog"
        >
          অনুমোদন
        </button>
        <button
          type="button"
          disabled={busyId === req.id}
          onClick={() =>
            setRejectingId(rejectingId === req.id ? null : req.id)
          }
          className="min-h-11 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-fog"
        >
          বাতিল
        </button>
        {rejectingId === req.id && (
          <div className="flex flex-col gap-2">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="বাতিলের কারণ"
              aria-label="বাতিলের কারণ"
              className="min-h-11 w-full rounded-xl border border-white/12 bg-white/[0.04] px-3 text-sm text-mist placeholder:text-fog/60 focus:border-accent/50 focus:bg-white/[0.07] focus:outline-none"
            />
            <button
              type="button"
              disabled={busyId === req.id || !reason.trim()}
              onClick={() => reject(req)}
              className="min-h-11 rounded-xl bg-white/[0.08] px-4 text-sm font-semibold text-mist ring-1 ring-white/12 transition hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-50"
            >
              বাতিল নিশ্চিত করুন
            </button>
          </div>
        )}
      </div>
    ) : (
      <span className="text-xs text-fog/70">
        {REQUEST_STATUS_BN[req.status] ?? req.status}
      </span>
    );

  return (
    <div>
      {notice && (
        <p className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </p>
      )}
      {error && (
        <p className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {/* Mobile: one card per request (no horizontal scroll). */}
      <div className="space-y-3 md:hidden">
        {requests.map((req) => (
          <article
            key={req.id}
            className="theme-card p-4"
          >
            <h3 className="font-display text-base font-bold text-mist">
              {req.brand}
            </h3>
            {req.company && (
              <p className="text-xs text-fog/70">{req.company}</p>
            )}
            {req.dosage_form && (
              <p className="text-xs text-fog/70">{req.dosage_form}</p>
            )}
            <p className="mt-2 text-sm text-mist">
              {req.generic_title ?? req.ingredients.join(" + ")}
            </p>
            {req.generic_title && req.ingredients.length > 0 && (
              <p className="text-xs text-fog/70">
                {req.ingredients.join(" + ")}
              </p>
            )}
            <p className="mt-1 text-sm text-fog">
              শক্তি:{" "}
              {req.strength_parts.length > 0
                ? req.strength_parts.join(" + ")
                : "—"}
            </p>
            <div className="mt-3">
              <SourceCell req={req} />
            </div>
            <p className="mt-2 text-xs text-fog/70">
              স্ক্যান: {req.scan_count} · {formatDate(req.first_seen)} →{" "}
              {formatDate(req.last_seen)}
            </p>
            <div className="mt-3">{actions(req)}</div>
          </article>
        ))}
      </div>

      {/* Desktop: table. */}
      <div className="theme-card hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/10 text-xs uppercase tracking-wide text-fog/70">
            <tr>
              <th className="px-4 py-3 font-semibold">ব্র্যান্ড</th>
              <th className="px-4 py-3 font-semibold">উপাদান</th>
              <th className="px-4 py-3 font-semibold">শক্তি</th>
              <th className="px-4 py-3 font-semibold">সূত্র</th>
              <th className="px-4 py-3 font-semibold">স্ক্যান</th>
              <th className="px-4 py-3 font-semibold">প্রথম / শেষ দেখা</th>
              <th className="px-4 py-3 font-semibold">করণীয়</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.07]">
            {requests.map((req) => (
              <tr key={req.id} className="transition hover:bg-white/[0.03]">
                <td className="px-4 py-3 font-medium text-mist">
                  {req.brand}
                  {req.company && (
                    <span className="block text-xs font-normal text-fog/70">
                      {req.company}
                    </span>
                  )}
                  {req.dosage_form && (
                    <span className="block text-xs font-normal text-fog/70">
                      {req.dosage_form}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-mist">
                  {req.generic_title ?? req.ingredients.join(" + ")}
                  {req.generic_title && req.ingredients.length > 0 && (
                    <span className="block text-xs text-fog/70">
                      {req.ingredients.join(" + ")}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-mist">
                  {req.strength_parts.length > 0
                    ? req.strength_parts.join(" + ")
                    : "—"}
                </td>
                <td className="px-4 py-3">
                  <SourceCell req={req} />
                </td>
                <td className="px-4 py-3 text-mist">{req.scan_count}</td>
                <td className="px-4 py-3 text-xs text-fog">
                  {formatDate(req.first_seen)}
                  <span className="block">{formatDate(req.last_seen)}</span>
                </td>
                <td className="px-4 py-3">{actions(req)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}