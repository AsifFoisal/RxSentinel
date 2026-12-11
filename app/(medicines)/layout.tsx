import DarkShell from "@/components/DarkShell";

// /medicines shares the landing-themed dark shell with /scan and
// /reconcile, so the directory reads as part of the same product.
export default function MedicinesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DarkShell active="medicines">{children}</DarkShell>;
}
