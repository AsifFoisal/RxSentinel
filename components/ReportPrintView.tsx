import type { Prescription, SafetyReport } from "@/lib/api";
import {
  DISCLAIMER_BN,
  confirmationReason,
  coverageFootnote,
  doseSummaryLine,
  findingBangla,
  formatBnDate,
  riskLabel,
  severityLabel,
} from "@/lib/bangla";

function strengthOf(med: Prescription["medicines"][number]): string {
  if (med.strength_parts && med.strength_parts.length > 0)
    return med.strength_parts.join(" + ");
  if (med.strength_mg != null) return `${med.strength_mg} mg`;
  return "—";
}

/** Risk → the site's emerald / amber / slate / red, darkened for paper. */
const RISK_PRINT: Record<
  string,
  { ink: string; chipBg: string; chipInk: string; band: string }
> = {
  Low: {
    ink: "#047857",
    chipBg: "#d1fae5",
    chipInk: "#065f46",
    band: "#ecfdf5",
  },
  Warning: {
    ink: "#b45309",
    chipBg: "#fef3c7",
    chipInk: "#92400e",
    band: "#fffbeb",
  },
  Unknown: {
    ink: "#475569",
    chipBg: "#f1f5f9",
    chipInk: "#334155",
    band: "#f8fafc",
  },
  High: {
    ink: "#b91c1c",
    chipBg: "#fee2e2",
    chipInk: "#991b1b",
    band: "#fef2f2",
  },
};

const SEVERITY_PRINT: Record<string, string> = {
  Major: "#991b1b",
  High: "#991b1b",
  Moderate: "#b45309",
  Warning: "#b45309",
  Minor: "#0f766e",
  Low: "#0f766e",
  Unknown: "#475569",
};

/**
 * Print-only Bangla report (the "PDF ডাউনলোড" button → window.print →
 * Save as PDF). Hidden on screen (`hidden`), shown only when printing.
 *
 * Designed as a paper document, not a screenshot: a brand gradient
 * header band, a risk verdict band, a ruled medicine table, severity-
 * coded finding cards, and a footer holding the dose summary, coverage
 * footnote and disclaimer. Print-safe throughout — no shadows, no
 * screen-only helpers, `break-inside` guards on rows and cards.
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
  const risk = report
    ? (RISK_PRINT[report.risk_level] ?? RISK_PRINT.Unknown)
    : RISK_PRINT.Unknown;

  return (
    <div
      className="hidden print:block"
      aria-hidden="true"
      style={{
        fontFamily:
          'var(--font-hind-siliguri), "Hind Siliguri", sans-serif',
        color: "#0f1b2d",
        fontSize: "13px",
        lineHeight: 1.65,
      }}
    >
      {/* ---------- Header band (site gradient) ---------- */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "16px",
          padding: "22px 26px",
          borderRadius: "14px",
          background: "linear-gradient(135deg, #14b8a6, #0ea5e9)",
          color: "#ffffff",
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        }}
      >
        <div>
          <div
            style={{
              fontFamily: '"Space Grotesk", sans-serif',
              fontSize: "22px",
              fontWeight: 700,
              letterSpacing: "0.3px",
              lineHeight: 1.2,
            }}
          >
            💊 Rx<span style={{ color: "#ccfbf1" }}>Sentinel</span>
          </div>
          <div style={{ marginTop: "4px", fontSize: "15px", fontWeight: 600 }}>
            ওষুধের নিরাপত্তা রিপোর্ট
          </div>
          <div style={{ fontSize: "11px", opacity: 0.85 }}>
            Medicine Safety Report · Bangladesh
          </div>
        </div>
        <div style={{ textAlign: "right", fontSize: "12px" }}>
          <div
            style={{
              fontSize: "10px",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              opacity: 0.8,
            }}
          >
            তারিখ
          </div>
          <div style={{ fontWeight: 600 }}>{formatBnDate()}</div>
          <div style={{ marginTop: "6px", opacity: 0.85 }}>
            {prescription.medicines.length}টি ওষুধ
          </div>
        </div>
      </div>

      {/* ---------- Verdict band ---------- */}
      <div
        style={{
          marginTop: "14px",
          padding: "14px 18px",
          borderRadius: "12px",
          border: `1.5px solid ${risk.ink}`,
          background: risk.band,
          display: "flex",
          alignItems: "center",
          gap: "14px",
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        }}
      >
        {report ? (
          <>
            <span
              style={{
                display: "inline-block",
                padding: "6px 14px",
                borderRadius: "999px",
                background: risk.chipBg,
                color: risk.chipInk,
                fontSize: "14px",
                fontWeight: 700,
                whiteSpace: "nowrap",
                WebkitPrintColorAdjust: "exact",
                printColorAdjust: "exact",
              }}
            >
              ঝুঁকি: {riskLabel(report.risk_level)}
            </span>
            <span style={{ fontSize: "13px" }}>
              <strong>
                {report.medicines_checked}টির মধ্যে{" "}
                {report.medicines_resolved}টি ওষুধ চেনা গেছে।
              </strong>
              {report.risk_level === "Low"
                ? " এই যাচাইয়ে কোনো সমস্যা পাওয়া যায়নি।"
                : ""}
            </span>
          </>
        ) : (
          <span style={{ fontSize: "13px" }}>
            কোনো ওষুধ নিশ্চিত হয়নি, তাই নিরাপত্তা যাচাই হয়নি।
          </span>
        )}
      </div>

      {/* ---------- Medicines table ---------- */}
      <h2
        style={{
          marginTop: "22px",
          marginBottom: "8px",
          fontSize: "16px",
          fontWeight: 700,
          color: "#0f1b2d",
        }}
      >
        ওষুধের তালিকা
      </h2>
      {prescription.medicines.length === 0 ? (
        <p
          style={{
            padding: "12px 16px",
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            background: "#f8fafc",
            color: "#475569",
          }}
        >
          এই ছবি থেকে কোনো ওষুধ নিশ্চিত হয়নি।
        </p>
      ) : (
        <table
          style={{
            width: "100%",
            borderCollapse: "separate",
            borderSpacing: 0,
            border: "1px solid #dbe4ef",
            borderRadius: "10px",
            overflow: "hidden",
            fontSize: "13px",
          }}
        >
          <thead>
            <tr>
              {["নাম", "জেনেরিক", "শক্তি", "দিনে মাত্রা"].map((h, i) => (
                <th
                  key={h}
                  style={{
                    textAlign: "left",
                    padding: "9px 12px",
                    background: "#0f1b2d",
                    color: "#ffffff",
                    fontSize: "12px",
                    fontWeight: 600,
                    letterSpacing: "0.02em",
                    WebkitPrintColorAdjust: "exact",
                    printColorAdjust: "exact",
                    ...(i > 0 ? { borderLeft: "1px solid #1f3350" } : {}),
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {prescription.medicines.map((med, i) => (
              <tr
                key={`${med.brand ?? med.generic ?? "med"}-${i}`}
                style={
                  i % 2 === 1
                    ? { background: "#f8fafc" }
                    : { background: "#ffffff" }
                }
              >
                <td
                  style={{
                    padding: "9px 12px",
                    fontWeight: 600,
                    verticalAlign: "top",
                  }}
                >
                  {med.brand ?? med.generic ?? "অজানা ওষুধ"}
                  {med.indications && (
                    <span
                      style={{
                        display: "block",
                        marginTop: "2px",
                        fontSize: "11px",
                        fontWeight: 400,
                        color: "#475569",
                      }}
                    >
                      <strong style={{ color: "#0f766e" }}>কীসের জন্য:</strong>{" "}
                      {med.indications}
                    </span>
                  )}
                  {med.provenance === "web-unverified" && (
                    <span
                      style={{
                        display: "block",
                        marginTop: "2px",
                        fontSize: "11px",
                        fontWeight: 500,
                        color: "#b45309",
                      }}
                    >
                      ওয়েব থেকে পাওয়া — যাচাই হয়নি
                    </span>
                  )}
                </td>
                <td
                  style={{
                    padding: "9px 12px",
                    color: "#334155",
                    verticalAlign: "top",
                    borderLeft: "1px solid #e2e8f0",
                  }}
                >
                  {med.generic ??
                    (med.ingredients ? med.ingredients.join(" + ") : "—")}
                </td>
                <td
                  style={{
                    padding: "9px 12px",
                    verticalAlign: "top",
                    borderLeft: "1px solid #e2e8f0",
                    whiteSpace: "nowrap",
                  }}
                >
                  {strengthOf(med)}
                </td>
                <td
                  style={{
                    padding: "9px 12px",
                    verticalAlign: "top",
                    borderLeft: "1px solid #e2e8f0",
                    whiteSpace: "nowrap",
                  }}
                >
                  {med.doses_per_day ?? "—"}
                  {med.expiry ? (
                    <span
                      style={{
                        display: "block",
                        fontSize: "11px",
                        color: "#64748b",
                      }}
                    >
                      মেয়াদ: {med.expiry}
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* ---------- Needs confirmation ---------- */}
      {prescription.needs_confirmation.length > 0 && (
        <div
          style={{
            marginTop: "18px",
            padding: "14px 18px",
            borderRadius: "12px",
            border: "1.5px solid #f59e0b",
            background: "#fffbeb",
            breakInside: "avoid",
            WebkitPrintColorAdjust: "exact",
            printColorAdjust: "exact",
          }}
        >
          <h2
            style={{
              fontSize: "14px",
              fontWeight: 700,
              color: "#92400e",
              marginBottom: "4px",
            }}
          >
            ⚠️ নিশ্চিত করা দরকার
          </h2>
          <p style={{ fontSize: "12px", color: "#78350f", marginBottom: "8px" }}>
            ছবি থেকে পড়া গেলেও এগুলো নিশ্চিত হয়নি — নিরাপত্তা যাচাইয়ে
            ধরা হয়নি।
          </p>
          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
            {prescription.needs_confirmation.map((item, i) => (
              <li key={`${item.brand ?? item.generic ?? "item"}-${i}`}>
                <strong>
                  {item.brand ?? item.generic ?? "অজানা ওষুধ"}
                </strong>
                {item.reason ? ` — ${confirmationReason(item.reason)}` : ""}
                {item.stated_generic
                  ? ` (লেখা জেনেরিক: ${item.stated_generic})`
                  : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ---------- Findings ---------- */}
      <h2
        style={{
          marginTop: "22px",
          marginBottom: "8px",
          fontSize: "16px",
          fontWeight: 700,
          color: "#0f1b2d",
        }}
      >
        ফলাফল
      </h2>
      {findings.length === 0 ? (
        <p
          style={{
            padding: "14px 18px",
            borderRadius: "10px",
            border: "1px solid #a7f3d0",
            background: "#ecfdf5",
            color: "#065f46",
            fontWeight: 600,
            WebkitPrintColorAdjust: "exact",
            printColorAdjust: "exact",
          }}
        >
          ✓ কোনো সমস্যা পাওয়া যায়নি।
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {findings.map((f, i) => {
            const b = findingBangla(f);
            const sevColor = SEVERITY_PRINT[f.severity] ?? "#475569";
            return (
              <div
                key={`${f.code}-${i}`}
                style={{
                  padding: "12px 16px",
                  borderRadius: "10px",
                  borderLeft: `4px solid ${sevColor}`,
                  borderTop: "1px solid #e2e8f0",
                  borderRight: "1px solid #e2e8f0",
                  borderBottom: "1px solid #e2e8f0",
                  background: "#ffffff",
                  breakInside: "avoid",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    flexWrap: "wrap",
                  }}
                >
                  <strong style={{ fontSize: "14px" }}>{b.headline}</strong>
                  <span
                    style={{
                      display: "inline-block",
                      padding: "2px 10px",
                      borderRadius: "999px",
                      border: `1px solid ${sevColor}`,
                      color: sevColor,
                      fontSize: "11px",
                      fontWeight: 700,
                      WebkitPrintColorAdjust: "exact",
                      printColorAdjust: "exact",
                    }}
                  >
                    {severityLabel(f.severity)}
                  </span>
                </div>
                <p style={{ marginTop: "4px", fontSize: "13px", color: "#334155" }}>
                  {b.sentence}
                </p>
                <p style={{ marginTop: "4px", fontSize: "12px", color: "#64748b" }}>
                  <strong>কী করবেন:</strong> {b.action}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* ---------- Footer: dose, coverage, disclaimer ---------- */}
      <div
        style={{
          marginTop: "20px",
          paddingTop: "12px",
          borderTop: "2px solid #0f1b2d",
        }}
      >
        <p style={{ fontSize: "13px", fontWeight: 600 }}>
          {doseSummaryLine(report)}
        </p>
        {coverage && (
          <p style={{ marginTop: "4px", fontSize: "11px", color: "#64748b" }}>
            {coverage}
          </p>
        )}
        <p style={{ marginTop: "10px", fontSize: "11px", color: "#475569" }}>
          {DISCLAIMER_BN}
        </p>
        <p
          style={{
            marginTop: "6px",
            fontSize: "11px",
            color: "#94a3b8",
            fontFamily: '"Space Grotesk", sans-serif',
          }}
        >
          RxSentinel · Medicine Safety Report · Generated{" "}
          {formatBnDate()}
        </p>
      </div>
    </div>
  );
}