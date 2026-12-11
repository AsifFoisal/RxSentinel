/**
 * Bangla display layer for RxSentinel.
 *
 * The backend report JSON stays English (source of truth). Everything
 * here translates it for display only — never send Bangla back to the
 * API. Medicine brand/generic names, strengths and Western digits
 * stay as-is; only the surrounding words are Bangla.
 */
import type {
  Finding,
  ReconcileRow,
  ReconcileRowStatus,
  SafetyReport,
} from "@/lib/api";

/** The one disclaimer, everywhere it appears (screen + print). */
export const DISCLAIMER_BN =
  "শুধু তথ্যের জন্য — এটি চিকিৎসা পরামর্শ নয়। ওষুধ বদলানোর আগে ফার্মাসিস্ট বা ডাক্তারকে জিজ্ঞেস করুন।";

export const RISK_BN: Record<string, string> = {
  Low: "কম ঝুঁকি",
  Warning: "সতর্কতা",
  Unknown: "অজানা",
  High: "বেশি ঝুঁকি",
};

export function riskLabel(level: string): string {
  return RISK_BN[level] ?? level;
}

export const SEVERITY_BN: Record<string, string> = {
  Major: "গুরুতর",
  Moderate: "মাঝারি",
  Minor: "সামান্য",
  Unknown: "অজানা",
  // Dose/expiry findings use High/Warning instead of Major/Moderate.
  High: "গুরুতর",
  Warning: "সতর্কতা",
  Low: "কম",
};

export function severityLabel(severity: string): string {
  return SEVERITY_BN[severity] ?? severity;
}

export interface FindingBangla {
  headline: string;
  sentence: string;
  /** Longer explanation for the "বিস্তারিত দেখুন" expander — Bangla,
      built from the finding's structured fields, never the engine's
      raw English detail text. */
  detail: string;
  /** What to do — the "কী করবেন" line. */
  action: string;
}

/**
 * Every finding kind safety_engine.py emits → a Bangla headline,
 * sentence, longer detail and action. Templates are built from the
 * finding's structured fields (ingredient_a/b, ingredient, medicine,
 * medicines, expiry, days_left), so medicine/ingredient names and
 * numbers stay as the engine reported them. The engine's English
 * detail/management prose is NOT shown — for interactions the
 * mechanism text stays English-only upstream, so the detail here is
 * a plain Bangla statement of what was checked.
 */
export function findingBangla(f: Finding): FindingBangla {
  const a = f.ingredient_a ?? "";
  const b = f.ingredient_b ?? "";
  const pair = a && b ? `${a} ও ${b}` : "";
  const meds = f.medicines?.join(", ") ?? "";
  switch (f.code) {
    case "duplicate_ingredient":
      return {
        headline: "একই উপাদান দুইবার আছে",
        sentence:
          "একই উপাদান দুটি ওষুধে আছে — একদিনের মোট মাত্রা বেশি হয়ে যেতে পারে।",
        detail: `${f.ingredient ?? "একই উপাদান"} উপাদানটি ${meds || "দুটি ওষুধে"} আছে। দুটি একসাথে খেলে একদিনের মোট মাত্রা নিরাপদ সীমার উপরে যেতে পারে, অথচ আলাদাভাবে দেখলে সেটা বোঝা যায় না।`,
        action: "দুটি ওষুধই আসলে দরকার কি না, ফার্মাসিস্ট বা ডাক্তারকে জিজ্ঞেস করুন।",
      };
    case "interaction_unknown":
      return {
        headline: "তথ্য নেই",
        sentence:
          "এই দুটি ওষুধ একসাথে খাওয়া নিয়ে আমাদের কাছে তথ্য নেই — নিশ্চিত হতে ফার্মাসিস্টকে জিজ্ঞেস করুন।",
        detail: pair
          ? `${pair} একসাথে খাওয়া নিয়ে ইন্টারঅ্যাকশন ডাটাবেজে কোনো তথ্য পাওয়া যায়নি। মানে এই জোড়াটি যাচাই করা হয়নি — নিরাপদ বলে ধরে নেওয়া যাবে না।`
          : "এই দুটি ওষুধ একসাথে খাওয়া নিয়ে ইন্টারঅ্যাকশন ডাটাবেজে কোনো তথ্য পাওয়া যায়নি। মানে এই জোড়াটি যাচাই করা হয়নি — নিরাপদ বলে ধরে নেওয়া যাবে না।",
        action: "এই সংমিশ্রণ সম্পর্কে ফার্মাসিস্ট বা ডাক্তারকে জিজ্ঞেস করুন।",
      };
    case "interaction":
      if (f.severity === "Major") {
        return {
          headline: "একসাথে খাওয়া ঝুঁকিপূর্ণ",
          sentence:
            "এই দুটি ওষুধ একসাথে খেলে গুরুতর সমস্যা হতে পারে। ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন।",
          detail: pair
            ? `${pair} একসাথে খেলে গুরুতর মিথস্ক্রিয়া হতে পারে বলে ডাটাবেজে চিহ্নিত আছে। নিজে থেকে এই সংমিশ্রণ এড়িয়ে চলুন, ডাক্তার বা ফার্মাসিস্টের পরামর্শ নিন।`
            : "এই দুটি ওষুধ একসাথে খেলে গুরুতর মিথস্ক্রিয়া হতে পারে বলে ডাটাবেজে চিহ্নিত আছে।",
          action: "একসাথে খাওয়ার আগে অবশ্যই ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন।",
        };
      }
      if (f.severity === "Moderate") {
        return {
          headline: "একসাথে খেলে সমস্যা হতে পারে",
          sentence:
            "এই দুটি ওষুধ একসাথে খেলে সমস্যা হতে পারে — সতর্ক থাকুন, ডাক্তার বা ফার্মাসিস্টকে জানান।",
          detail: pair
            ? `${pair} একসাথে খেলে মাঝারি মিথস্ক্রিয়া হতে পারে বলে ডাটাবেজে চিহ্নিত আছে।`
            : "এই দুটি ওষুধ একসাথে খেলে মাঝারি মিথস্ক্রিয়া হতে পারে।",
          action: "একসাথে খাওয়ার আগে ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন।",
        };
      }
      if (f.severity === "Minor") {
        return {
          headline: "সামান্য মিথস্ক্রিয়া",
          sentence: "এই দুটি ওষুধ একসাথে খেলে সামান্য সমস্যা হতে পারে।",
          detail: pair
            ? `${pair} একসাথে খেলে সামান্য মিথস্ক্রিয়া হতে পারে বলে ডাটাবেজে চিহ্নিত আছে।`
            : "এই দুটি ওষুধ একসাথে খেলে সামান্য মিথস্ক্রিয়া হতে পারে।",
          action: "সাধারণত সামলানো যায় — তবু ফার্মাসিস্টকে জানিয়ে রাখুন।",
        };
      }
      return {
        headline: "তথ্য নেই",
        sentence:
          "এই দুটি ওষুধ একসাথে খাওয়া নিয়ে আমাদের কাছে তথ্য নেই — নিশ্চিত হতে ফার্মাসিস্টকে জিজ্ঞেস করুন।",
        detail: pair
          ? `${pair} একসাথে খাওয়া নিয়ে ইন্টারঅ্যাকশন ডাটাবেজে কোনো তথ্য পাওয়া যায়নি। মানে এই জোড়াটি যাচাই করা হয়নি।`
          : "এই দুটি ওষুধ একসাথে খাওয়া নিয়ে তথ্য পাওয়া যায়নি।",
        action: "এই সংমিশ্রণ সম্পর্কে ফার্মাসিস্ট বা ডাক্তারকে জিজ্ঞেস করুন।",
      };
    case "dose_over_max":
      return {
        headline: "মাত্রা বেশি",
        sentence: "একদিনের মোট মাত্রা নিরাপদ সীমার বেশি হয়ে গেছে।",
        detail: `${f.ingredient ?? "এই উপাদানের"} মোট দৈনিক মাত্রা নিরাপদ সীমার বেশি হয়ে গেছে (${meds})। এমন অবস্থায় এই সংমিশ্রণ যেমন আছে তেমন খাওয়া ঠিক নয়।`,
        action: "আজই ফার্মাসিস্ট বা ডাক্তারকে জিজ্ঞেস করুন — নিজের মতো মাত্রা বদলাবেন না।",
      };
    case "dose_near_max":
      return {
        headline: "মাত্রা সীমার কাছাকাছি",
        sentence: "একদিনের মোট মাত্রা নিরাপদ সীমার কাছাকাছি চলে এসেছে।",
        detail: `${f.ingredient ?? "এই উপাদানের"} মোট দৈনিক মাত্রা নিরাপদ সীমার কাছাকাছি চলে এসেছে (${meds})। আর এক ডোজ, বা একই উপাদানযুক্ত আরেকটি ওষুধ যোগ করলেই সীমা পেরিয়ে যেতে পারে।`,
        action: "একই উপাদানযুক্ত আরেকটি ওষুধ যোগ করার আগে ফার্মাসিস্টকে জিজ্ঞেস করুন।",
      };
    case "dose_max_unknown":
      return {
        headline: "মাত্রার তথ্য নেই",
        sentence:
          "এই উপাদানের দৈনিক সর্বোচ্চ মাত্রার তথ্য আমাদের কাছে নেই, তাই যাচাই করা যায়নি।",
        detail: `${f.ingredient ?? "এই উপাদানগুলোর"} দৈনিক সর্বোচ্চ মাত্রার তথ্য আমাদের কাছে নেই, তাই মোট মাত্রা নিরাপদ কি না যাচাই করা যায়নি। মানে এটি যাচাই করা হয়নি — নিরাপদ বলে ধরে নেওয়া যাবে না।`,
        action: "দৈনিক নিরাপদ সীমা কত, ফার্মাসিস্ট বা ডাক্তারকে জিজ্ঞেস করুন।",
      };
    case "expired":
      return {
        headline: "মেয়াদ শেষ",
        sentence:
          "এই ওষুধের মেয়াদ শেষ হয়ে গেছে — এটি খাবেন না, ফার্মেসিতে ফেরত দিন।",
        detail: `${f.medicine ?? "এই ওষুধটির"} মেয়াদ ${f.expiry ?? ""} তারিখে শেষ হয়ে গেছে। মেয়াদ শেষ ওষুধ খাওয়া ঠিক নয়।`,
        action: "এই ওষুধটি খাবেন না — ফার্মেসিতে ফেরত দিন।",
      };
    case "expiring_soon":
      return {
        headline: "মেয়াদ শীঘ্রই শেষ হবে",
        sentence:
          "এই ওষুধের মেয়াদ শীঘ্রই শেষ হবে — ব্যবহারের আগে মেয়াদ দেখে নিন।",
        detail: `${f.medicine ?? "এই ওষুধটির"} মেয়াদ ${f.expiry ?? ""} তারিখে শেষ হবে${f.days_left != null ? ` (আর ${f.days_left} দিন)` : ""}। মেয়াদ শেষ হওয়ার আগেই এই প্যাক শেষ করুন, আর নতুন প্যাক কেনার আগে তার মেয়াদও দেখে নিন।`,
        action: "মেয়াদের আগেই ব্যবহার করুন; নতুন প্যাক কেনার সময় মেয়াদ যাচাই করুন।",
      };
    case "expiry_unparseable":
      return {
        headline: "মেয়াদ পড়া যায়নি",
        sentence:
          "এই ওষুধের মেয়াদের তারিখ পড়া যায়নি — প্যাকেটে দেখে নিন।",
        detail: `${f.medicine ?? "এই ওষুধটির"} মেয়াদের তারিখ পড়া যায়নি, তাই মেয়াদ যাচাই করা হয়নি। প্যাকেটে ছাপা তারিখ দেখে নিন।`,
        action: "প্যাকেটে ছাপা মেয়াদের তারিখ দেখে নিন।",
      };
    // Not listed in the spec, but the engine emits it (assess() for a
    // medicine the database does not carry) — map it, don't drop it.
    case "unresolved_medicine":
      return {
        headline: "ওষুধটি চেনা যায়নি",
        sentence:
          "এই ওষুধটি আমাদের ডাটাবেজে পাওয়া যায়নি, তাই নিরাপত্তা যাচাইয়ে ধরা হয়নি।",
        detail: `${f.medicine ?? "এই ওষুধটি"} আমাদের ডাটাবেজে পাওয়া যায়নি, তাই এর উপাদান ও নিরাপত্তা যাচাই করা যায়নি। ভুল নাম পড়া হয়ে থাকতে পারে।`,
        action: "বানান ঠিক আছে কি না দেখুন, অথবা ওষুধটি ডাটাবেজে যোগ করতে অ্যাডমিনকে জানান।",
      };
    // --- Authenticity / batch / recall notices ---------------------
    case "company_mismatch":
      return {
        headline: "কোম্পানির নাম মিলছে না",
        sentence:
          "প্যাকেটে ছাপা কোম্পানি আমাদের ডাটাবেজের সঙ্গে মিলছে না।",
        detail: `${f.medicine ?? "এই ওষুধটির"} প্যাকেটে লেখা আছে “${f.spoken ?? "?"}”, কিন্তু আমাদের ডাটাবেজে আছে “${f.database ?? "?"}”। এটি নকল, রিপ্যাক করা বা ভুল ছাপার লক্ষণ হতে পারে।`,
        action:
          "লাইসেন্সপ্রাপ্ত ফার্মেসি থেকে কিনুন এবং ফার্মাসিস্টকে প্যাকেটটি যাচাই করতে বলুন।",
      };
    case "strength_mismatch":
      return {
        headline: "শক্তি মিলছে না",
        sentence:
          "প্যাকেটে ছাপা মাত্রা আমাদের ডাটাবেজের সঙ্গে মিলছে না।",
        detail: `${f.medicine ?? "এই ওষুধটির"} প্যাকেটে দেখা যাচ্ছে ${f.spoken ?? "?"}, কিন্তু ডাটাবেজে আছে ${f.database ?? "?"}। ভুল প্যাক বা ভুল ছাপা হতে পারে।`,
        action:
          "প্যাকেটে ছাপা মাত্রা ফার্মাসিস্টকে দেখিয়ে যাচাই করুন।",
      };
    case "batch_format_unusual":
      return {
        headline: "ব্যাচ নম্বর অস্বাভাবিক",
        sentence:
          "ব্যাচ নম্বরটি সাধারণভাবে ছাপা ব্যাচের মতো দেখাচ্ছে না।",
        detail: `“${f.batch ?? "?"}” — ব্যাচ নম্বরের কোনো কেন্দ্রীয় রেজিস্ট্রি আমাদের কাছে নেই, তাই আমরা ব্যাচের সত্যতা যাচাই করতে পারি না। শুধু ছাপার ধরনটি অস্বাভাবিক মনে হচ্ছে।`,
        action: "প্যাকেটটি ফার্মাসিস্টকে দেখিয়ে ব্যাচ নম্বর যাচাই করান।",
      };
    case "recall_match":
      return {
        headline: "সতর্কতা নোটিশ পাওয়া গেছে",
        sentence:
          "এই ওষুধের বিরুদ্ধে একটি অফিসিয়াল সতর্কতা/রিকল নোটিশ আছে।",
        detail: f.detail ?? "সতর্কতা নোটিশের বিবরণ দেখুন।",
        action:
          "প্যাকেটটি ব্যবহার করবেন না — ফার্মেসিতে ফেরত দিন এবং অফিসিয়াল নোটিশটি যাচাই করুন।",
      };
    default:
      // Unknown future kind: never hide the finding. The engine title
      // is English, so pair it with a Bangla framing line instead of
      // presenting it as-is.
      return {
        headline: "যাচাইয়ে সমস্যা পাওয়া গেছে",
        sentence: "নিচের বিবরণ দেখুন।",
        detail: f.title,
        action: "বিস্তারিত বিষয়ে ফার্মাসিস্ট বা ডাক্তারকে জিজ্ঞেস করুন।",
      };
  }
}

/** Dose summary as ONE short line (screen + print). */
export function doseSummaryLine(report: SafetyReport | null): string {
  if (!report) return "মাত্রার সারসংক্ষেপ নেই — নিরাপত্তা যাচাই হয়নি।";
  const doseFindings = report.findings.filter((f) =>
    f.code.startsWith("dose_"),
  );
  if (doseFindings.length === 0) return "মাত্রায় কোনো সমস্যা পাওয়া যায়নি।";
  return `মাত্রা: ${doseFindings
    .map((f) => findingBangla(f).headline)
    .join(" · ")}`;
}

/** Coverage as a small footnote, not a prominent section. */
export function coverageFootnote(report: SafetyReport | null): string | null {
  const c = report?.coverage;
  if (!c) return null;
  const unparseable =
    c.expiry_unparseable > 0
      ? ` (${c.expiry_unparseable}টি মেয়াদ পড়া যায়নি)`
      : "";
  return (
    `যাচাই হয়েছে: ${c.pairs_checked} জোড়া মিথস্ক্রিয়া ` +
    `(${c.pairs_with_data}টির তথ্য আছে), ${c.ingredients_totalled}টি উপাদানের মাত্রা, ` +
    `${c.expiry_checked}টি মেয়াদ${unparseable}।`
  );
}

/** Bangla date, the one-liner from the spec. */
export function formatBnDate(d: Date = new Date()): string {
  return d.toLocaleDateString("bn-BD", { dateStyle: "full" });
}

/** What the auto mode decided, from the intake's `source` field. */
export function autoDetectedLabel(source?: string): string | null {
  if (source === "paddle") return "স্বয়ংক্রিয়ভাবে চেনা হয়েছে: ছাপা লেখা";
  if (source === "llm") return "স্বয়ংক্রিয়ভাবে চেনা হয়েছে: হাতের লেখা";
  return null;
}

export const RECONCILE_STATUS_BN: Record<ReconcileRowStatus, string> = {
  matched: "মিলেছে",
  substituted: "বদলি দেওয়া হয়েছে",
  wrong_strength: "ভুল মাত্রা",
  missing: "পাওয়া যায়নি",
  extra: "অতিরিক্ত",
};

export const REQUEST_STATUS_BN: Record<string, string> = {
  pending: "অপেক্ষমাণ",
  approved: "অনুমোদিত",
  rejected: "বাতিল",
};

/** Reconcile row note in Bangla, built from the row itself — the
 * backend's English `note` is never shown. Dose-difference and
 * unverified already have their own chips on the row, so the note
 * only carries the base sentence. */
export function reconcileRowNote(row: ReconcileRow): string {
  const prescribed =
    row.prescribed?.brand ?? row.prescribed?.generic ?? "ওষুধ";
  const dispensed =
    row.dispensed?.brand ?? row.dispensed?.generic ?? "ওষুধ";
  switch (row.status) {
    case "matched":
      return "একই ওষুধ, একই মাত্রা।";
    case "substituted":
      return `${prescribed}-র বদলে ${dispensed} দেওয়া হয়েছে — একই উপাদান।`;
    case "wrong_strength":
      return "একই ওষুধ, কিন্তু মাত্রা আলাদা।";
    case "missing":
      return "প্রেসক্রিপশনে আছে, কিন্তু দেওয়া হয়নি।";
    case "extra":
      return "প্রেসক্রিপশনে নেই, কিন্তু দেওয়া হয়েছে।";
    default:
      return row.note || "";
  }
}

/** Why a medicine needs confirmation — the backend sends two
 * English reasons; anything else falls back to a plain Bangla line
 * rather than showing English. */
export function confirmationReason(reason?: string | null): string {
  if (reason === "not in the medicine database")
    return "ওষুধের তালিকায় নেই";
  if (reason === "low OCR confidence") return "পরিষ্কার পড়া যায়নি";
  if (reason) return "যাচাই করা যায়নি";
  return "";
}
