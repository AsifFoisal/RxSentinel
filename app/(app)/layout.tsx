import DarkShell from "@/components/DarkShell";

// The dark app shell: night background, ambient glows, mist/fog text
// and the teal accent. Serves /admin only — /scan and /reconcile
// already live here; the landing has its own.
export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DarkShell active="admin">{children}</DarkShell>;
}