import type { Prescription, SafetyReport } from "@/lib/api";
import {
  DISCLAIMER_BN,
  coverageFootnote,
  doseSummaryLine,
  findingBangla,
  formatBnDate,
  riskLabel,
} from "@/lib/bangla";

function strengthOf(med: Prescription["medicines"][number]): string {
  if (med.strength_parts && med.strength_parts.length > 0)
    return med.strength_parts.join(" + ");
  if (med.strength_mg != null) return `${med.strength_mg} mg`;
  return "—";
}

/**
 * Print-only Bangla report. Hidden on screen (`hidden`), shown only
 * when printing (`print:block`) — the user picks "Save as PDF" in the
 * print dialog. Rendered on the scan page whenever a scan exists.
 */
export default function ReportPrintView({
  prescription,
  report,
}: {
  prescription: Prescription;
  report: SafetyReport | null;
}) {
  const findings = report?.findings ?? [];
  const coverage = coverageFootnote(report);

  return (
    <div className="hidden print:block" aria-hidden="true">
      <h1 className="text-xl font-bold text-black">
        RxSentinel — ওষুধের নিরাপত্তা রিপোর্ট
      </h1>
      <p className="mt-1 text-sm text-black">{formatBnDate()}</p>

      {report ? (
        <p className="mt-3 text-sm font-semibold text-black">
          ঝুঁকি: {riskLabel(report.risk_level)} — {report.medicines_checked}
          টির মধ্যে {report.medicines_resolved}টি ওষুধ চেনা গেছে।
        </p>
      ) : (
        <p className="mt-3 text-sm text-black">
          কোনো ওষুধ নিশ্চিত হয়নি, তাই নিরাপত্তা যাচাই হয়নি।
        </p>
      )}

      <h2 className="mt-5 text-base font-bold text-black">ওষুধ</h2>
      {prescription.medicines.length === 0 ? (
        <p className="mt-1 text-sm text-black">
          এই ছবি থেকে কোনো ওষুধ নিশ্চিত হয়নি।
        </p>
      ) : (
        <table className="mt-2 w-full border-collapse text-sm text-black">
          <thead>
            <tr>
              <th className="border border-black/30 px-2 py-1 text-left">
                নাম
              </th>
              <th className="border border-black/30 px-2 py-1 text-left">
                জেনেরিক
              </th>
              <th className="border border-black/30 px-2 py-1 text-left">
                শক্তি
              </th>
              <th className="border border-black/30 px-2 py-1 text-left">
                দিনে মাত্রা
              </th>
            </tr>
          </thead>
          <tbody>
            {prescription.medicines.map((med, i) => (
              <tr key={`${med.brand ?? med.generic ?? "med"}-${i}`}>
                <td className="border border-black/30 px-2 py-1">
                  {med.brand ?? med.generic ?? "অজানা ওষুধ"}
                </td>
                <td className="border border-black/30 px-2 py-1">
                  {med.generic ??
                    (med.ingredients ? med.ingredients.join(" + ") : "—")}
                </td>
                <td className="border border-black/30 px-2 py-1">
                  {strengthOf(med)}
                </td>
                <td className="border border-black/30 px-2 py-1">
                  {med.doses_per_day ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="mt-5 text-base font-bold text-black">ফলাফল</h2>
      {findings.length === 0 ? (
        <p className="mt-1 text-sm text-black">
          কোনো সমস্যা পাওয়া যায়নি।
        </p>
      ) : (
        <ul className="mt-1 space-y-2 text-sm text-black">
          {findings.map((f, i) => {
            const b = findingBangla(f);
            return (
              <li key={`${f.code}-${i}`}>
                <strong>{b.headline}</strong> — {b.sentence}
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 text-sm text-black">{doseSummaryLine(report)}</p>
      {coverage && (
        <p className="mt-1 text-xs text-black/70">{coverage}</p>
      )}
      <p className="mt-4 border-t border-black/30 pt-3 text-xs text-black">
        {DISCLAIMER_BN}
      </p>
    </div>
  );
}
