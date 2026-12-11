import DarkShell from "@/components/DarkShell";

// Dark shell for the dedicated scan page — matches the landing's
// look (night background, ambient glows, teal accent). No Three.js
// here: the scan flow is the focus and the page must stay fast.
// /reconcile uses the same shell; the light (app) shell serves
// /admin only.
export default function ScanLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DarkShell active="scan">{children}</DarkShell>;
}
