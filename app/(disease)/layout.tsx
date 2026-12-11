import DarkShell from "@/components/DarkShell";

// /disease shares the landing-themed dark shell with /scan etc.
export default function DiseaseLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DarkShell active="disease">{children}</DarkShell>;
}
