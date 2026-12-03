/**
 * Demo fixtures for the /reconcile page — one click, no images
 * needed. Each fixture is two scan-output-shaped Prescription
 * objects (medicines carry brand, generic, strength_parts,
 * doses_per_day; needs_confirmation is empty), so the demo is
 * deterministic and does not depend on the DB.
 *
 * Compositions are the verified real ones:
 * - Napa Extra = Paracetamol 500mg + Caffeine 65mg
 * - Seclo = Omeprazole 20mg
 * - Aspirin = Aspirin 75mg
 * - Ace Plus = Paracetamol 500mg + Caffeine 65mg
 */
import type { Medicine, Prescription } from "@/lib/api";

export interface ReconcileDemo {
  label: string;
  description: string;
  prescription: Prescription;
  dispensed: Prescription;
}

const NAPA_EXTRA: Medicine = {
  brand: "Napa Extra",
  generic: "Paracetamol + Caffeine",
  strength_parts: ["500 mg", "65 mg"],
  doses_per_day: 2,
};

const SECLO: Medicine = {
  brand: "Seclo",
  generic: "Omeprazole",
  strength_parts: ["20 mg"],
  doses_per_day: 1,
};

const ASPIRIN: Medicine = {
  brand: "Aspirin",
  generic: "Aspirin",
  strength_parts: ["75 mg"],
  doses_per_day: 1,
};

const ACE_PLUS: Medicine = {
  brand: "Ace Plus",
  generic: "Paracetamol + Caffeine",
  strength_parts: ["500 mg", "65 mg"],
  doses_per_day: 2,
};

/** Fresh copies, so a demo never shares medicine objects with another. */
function prescriptionOf(...medicines: Medicine[]): Prescription {
  return {
    medicines: medicines.map((m) => ({ ...m, strength_parts: [...(m.strength_parts ?? [])] })),
    needs_confirmation: [],
  };
}

export const RECONCILE_DEMOS: ReconcileDemo[] = [
  {
    label: "সব মিলেছে",
    description:
      "লেখা ছিল Napa Extra + Seclo, দেওয়া হয়েছে একই দুটি — সব মিলেছে।",
    prescription: prescriptionOf(NAPA_EXTRA, SECLO),
    dispensed: prescriptionOf(NAPA_EXTRA, SECLO),
  },
  {
    label: "বদলি",
    description:
      "লেখা ছিল Napa Extra, দেওয়া হয়েছে Ace Plus — উপাদান আর মাত্রা একই, ব্র্যান্ড আলাদা।",
    prescription: prescriptionOf(NAPA_EXTRA),
    dispensed: prescriptionOf(ACE_PLUS),
  },
  {
    label: "ওষুধ পাওয়া যায়নি",
    description:
      "লেখা ছিল Napa Extra + Seclo + Aspirin, দেওয়া হয়েছে শুধু Napa Extra + Seclo — Aspirin পাওয়া যায়নি।",
    prescription: prescriptionOf(NAPA_EXTRA, SECLO, ASPIRIN),
    dispensed: prescriptionOf(NAPA_EXTRA, SECLO),
  },
];
