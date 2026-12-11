import { DISCLAIMER_BN } from "@/lib/bangla";

/**
 * Standing medical disclaimer, at the foot of every page. `variant`
 * picks the palette for the shell it sits in: light for /admin, dark
 * for the landing-themed /scan and /reconcile surfaces.
 */
export default function Disclaimer({
  variant = "light",
}: {
  variant?: "light" | "dark";
}) {
  const tone =
    variant === "dark"
      ? "border-white/10 text-fog/80"
      : "border-ink-100 text-ink-400";

  return (
    <p
      className={`mt-8 border-t pt-5 text-center text-xs leading-relaxed ${tone}`}
    >
      {DISCLAIMER_BN}
    </p>
  );
}
