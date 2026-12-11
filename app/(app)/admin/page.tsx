"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ApiError,
  listMedicineRequests,
  type MedicineRequest,
  type RequestStatus,
} from "@/lib/api";
import AdminTable from "@/components/AdminTable";
import { REQUEST_STATUS_BN } from "@/lib/bangla";

const PASSWORD_KEY = "rxsentinel-admin-password";
const TABS: RequestStatus[] = ["pending", "approved", "rejected"];

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
};

export default function AdminPage() {
  const [password, setPassword] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState("");
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateBusy, setGateBusy] = useState(false);
  const [tab, setTab] = useState<RequestStatus>("pending");
  const [requests, setRequests] = useState<MedicineRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (pw: string, status: RequestStatus) => {
      setLoading(true);
      setError(null);
      try {
        setRequests(await listMedicineRequests(pw, status));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          setPassword(null);
          sessionStorage.removeItem(PASSWORD_KEY);
          setGateError("ভুল পাসওয়ার্ড।");
        } else {
          setError(
            e instanceof ApiError
              ? e.message
              : "অনুরোধ লোড হয়নি। আবার চেষ্টা করুন।",
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Restore a previously entered password for this browser session.
  useEffect(() => {
    const saved = sessionStorage.getItem(PASSWORD_KEY);
    if (saved) setPassword(saved);
  }, []);

  useEffect(() => {
    if (password) void load(password, tab);
  }, [password, tab, load]);

  const signIn = async () => {
    if (!passwordInput.trim()) {
      setGateError("অ্যাডমিন পাসওয়ার্ড দিন।");
      return;
    }
    setGateBusy(true);
    setGateError(null);
    try {
      // A list call is the password check: 401 means wrong password.
      await listMedicineRequests(passwordInput, "pending");
      sessionStorage.setItem(PASSWORD_KEY, passwordInput);
      setPassword(passwordInput);
      setPasswordInput("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setGateError("ভুল পাসওয়ার্ড।");
      } else {
        setGateError(
          e instanceof ApiError
            ? e.message
            : "ব্যাকএন্ডের সাথে যোগাযোগ হয়নি। আবার চেষ্টা করুন।",
        );
      }
    } finally {
      setGateBusy(false);
    }
  };

  const signOut = () => {
    sessionStorage.removeItem(PASSWORD_KEY);
    setPassword(null);
    setRequests([]);
  };

  if (!password) {
    return (
      <motion.div
        {...fadeUp}
        className="relative overflow-hidden pt-4 pb-1 text-center sm:pt-8"
      >
        <span className="theme-ghost" aria-hidden>
          03
        </span>
        <div className="relative z-10 mx-auto max-w-md">
          <div className="theme-tag">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            ওষুধ যাচাইয়ের ড্যাশবোর্ড
          </div>
          <h1 className="mt-5 font-display text-3xl font-bold leading-tight tracking-tight text-mist sm:text-4xl">
            অ্যাডমিন — <span className="theme-hl">ওষুধ যাচাই</span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-fog">
            স্ক্যানের সময় ওয়েব থেকে পাওয়া ওষুধগুলো দেখতে অ্যাডমিন
            পাসওয়ার্ড দিন — যেগুলো এখনো ডাটাবেজে নেই।
          </p>
          <div className="theme-card mt-6 p-5 text-left sm:p-6">
            <label
              htmlFor="admin-password"
              className="text-sm font-medium text-mist"
            >
              অ্যাডমিন পাসওয়ার্ড
            </label>
            <input
              id="admin-password"
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void signIn();
              }}
              className="mt-2 min-h-12 w-full rounded-xl border border-white/12 bg-white/[0.04] px-4 text-sm text-mist placeholder:text-fog/60 focus:border-accent/50 focus:bg-white/[0.07] focus:outline-none"
            />
            {gateError && (
              <p role="alert" className="mt-2 text-sm text-red-300">
                {gateError}
              </p>
            )}
            <button
              type="button"
              onClick={() => void signIn()}
              disabled={gateBusy}
              className="theme-btn-solid mt-4 min-h-12 w-full rounded-xl"
            >
              {gateBusy ? "যাচাই হচ্ছে…" : "সাইন ইন"}
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div {...fadeUp} className="space-y-6 sm:space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-mist sm:text-3xl">
            ওষুধ যাচাইয়ের <span className="theme-hl">তালিকা</span>
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-fog">
            স্ক্যানের সময় ওয়েব থেকে পাওয়া ওষুধ, যাচাইয়ের অপেক্ষায়।
            অনুমোদন করলে ওষুধটি ডাটাবেজে যোগ হবে; বাতিল করলে কারণসহ
            বাদ যাবে।
          </p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="theme-btn-ghost min-h-11 shrink-0 rounded-full px-4 text-sm"
        >
          সাইন আউট
        </button>
      </div>

      <div
        className="flex gap-2 overflow-x-auto"
        role="tablist"
        aria-label="অনুরোধের অবস্থা"
      >
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`min-h-11 shrink-0 rounded-full px-5 text-sm font-medium transition ${
              tab === t
                ? "bg-accent/15 text-accent ring-1 ring-accent/40"
                : "bg-white/[0.04] text-fog ring-1 ring-white/10 hover:bg-white/[0.07] hover:text-mist"
            }`}
          >
            {REQUEST_STATUS_BN[t] ?? t}
          </button>
        ))}
      </div>

      {loading && (
        <p className="flex items-center gap-2 text-sm text-fog">
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/15 border-t-accent" />
          লোড হচ্ছে…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}
      {!loading && !error && (
        <AdminTable
          requests={requests}
          password={password}
          onChanged={() => void load(password, tab)}
        />
      )}
    </motion.div>
  );
}