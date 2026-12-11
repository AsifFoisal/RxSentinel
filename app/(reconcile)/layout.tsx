import DarkShell from "@/components/DarkShell";

// /reconcile shares the landing-themed dark shell with /scan: the
// night background, ambient glows and teal accent carry over, so the
// page reads as part of the same product rather than the old light
// admin panel.
export default function ReconcileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DarkShell active="reconcile">{children}</DarkShell>;
}
