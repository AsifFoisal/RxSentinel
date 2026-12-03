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
}

/**
 * Every finding kind safety_engine.py emits → a short Bangla headline
 * + ONE simple sentence. The long English detail/management text is
 * never translated; it goes behind the "বিস্তারিত দেখুন" expander.
 */
export function findingBangla(f: Finding): FindingBangla {
  switch (f.code) {
    case "duplicate_ingredient":
      return {
        headline: "একই উপাদান দুইবার আছে",
        sentence:
          "একই উপাদান দুটি ওষুধে আছে — একদিনের মোট মাত্রা বেশি হয়ে যেতে পারে।",
      };
    case "interaction_unknown":
      return {
        headline: "তথ্য নেই",
        sentence:
          "এই দুটি ওষুধ একসাথে খাওয়া নিয়ে আমাদের কাছে তথ্য নেই — নিশ্চিত হতে ফার্মাসিস্টকে জিজ্ঞেস করুন।",
      };
    case "interaction":
      if (f.severity === "Major") {
        return {
          headline: "একসাথে খাওয়া ঝুঁকিপূর্ণ",
          sentence:
            "এই দুটি ওষুধ একসাথে খেলে গুরুতর সমস্যা হতে পারে। ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন।",
        };
      }
      if (f.severity === "Moderate") {
        return {
          headline: "একসাথে খেলে সমস্যা হতে পারে",
          sentence:
            "এই দুটি ওষুধ একসাথে খেলে সমস্যা হতে পারে — সতর্ক থাকুন, ডাক্তার বা ফার্মাসিস্টকে জানান।",
        };
      }
      if (f.severity === "Minor") {
        return {
          headline: "সামান্য মিথস্ক্রিয়া",
          sentence: "এই দুটি ওষুধ একসাথে খেলে সামান্য সমস্যা হতে পারে।",
        };
      }
      return {
        headline: "তথ্য নেই",
        sentence:
          "এই দুটি ওষুধ একসাথে খাওয়া নিয়ে আমাদের কাছে তথ্য নেই — নিশ্চিত হতে ফার্মাসিস্টকে জিজ্ঞেস করুন।",
      };
    case "dose_over_max":
      return {
        headline: "মাত্রা বেশি",
        sentence: "একদিনের মোট মাত্রা নিরাপদ সীমার বেশি হয়ে গেছে।",
      };
    case "dose_near_max":
      return {
        headline: "মাত্রা সীমার কাছাকাছি",
        sentence: "একদিনের মোট মাত্রা নিরাপদ সীমার কাছাকাছি চলে এসেছে।",
      };
    case "dose_max_unknown":
      return {
        headline: "মাত্রার তথ্য নেই",
        sentence:
          "এই উপাদানের দৈনিক সর্বোচ্চ মাত্রার তথ্য আমাদের কাছে নেই, তাই যাচাই করা যায়নি।",
      };
    case "expired":
      return {
        headline: "মেয়াদ শেষ",
        sentence:
          "এই ওষুধের মেয়াদ শেষ হয়ে গেছে — এটি খাবেন না, ফার্মেসিতে ফেরত দিন।",
      };
    case "expiring_soon":
      return {
        headline: "মেয়াদ শীঘ্রই শেষ হবে",
        sentence:
          "এই ওষুধের মেয়াদ শীঘ্রই শেষ হবে — ব্যবহারের আগে মেয়াদ দেখে নিন।",
      };
    case "expiry_unparseable":
      return {
        headline: "মেয়াদ পড়া যায়নি",
        sentence:
          "এই ওষুধের মেয়াদের তারিখ পড়া যায়নি — প্যাকেটে দেখে নিন।",
      };
    // Not listed in the spec, but the engine emits it (assess() for a
    // medicine the database does not carry) — map it, don't drop it.
    case "unresolved_medicine":
      return {
        headline: "ওষুধটি চেনা যায়নি",
        sentence:
          "এই ওষুধটি আমাদের ডাটাবেজে পাওয়া যায়নি, তাই নিরাপত্তা যাচাইয়ে ধরা হয়নি।",
      };
    default:
      // Unknown future kind: never hide the finding, fall back to the
      // engine's own title so nothing is lost.
      return {
        headline: "যাচাইয়ে সমস্যা পাওয়া গেছে",
        sentence: f.title,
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
