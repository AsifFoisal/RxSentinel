import Link from "next/link";
import Disclaimer from "@/components/Disclaimer";

type Page = "scan" | "disease" | "medicines" | "reconcile";

const NAV: { key: Page; href: string; label: string }[] = [
  { key: "scan", href: "/scan", label: "স্ক্যান" },
  { key: "disease", href: "/disease", label: "রোগ" },
  { key: "medicines", href: "/medicines", label: "ওষুধ" },
  { key: "reconcile", href: "/reconcile", label: "মিলান" },
];

/**
 * Dark shell shared by /scan and /reconcile.
 *
 * It is deliberately the landing's look — night background, the same
 * two ambient radial glows, mist/fog text and the teal accent — so
 * the product reads as one surface: land on the dark hero, step into
 * the dark app. (The light shell now serves /admin only.)
 *
 * `active` marks the current nav item; the shimmering hairline at the
 * top is the landing's scroll-progress bar at rest.
 */
export default function DarkShell({
  active,
  children,
}: {
  // "admin" kept so /(app) layout type-checks; no nav item matches it.
  active: Page | "admin";
  children: React.ReactNode;
}) {
  return (
    <div className="relative min-h-screen bg-night text-mist">
      {/* the landing's fixed top hairline, as a static accent */}
      <div
        aria-hidden
        className="fixed inset-x-0 top-0 z-50 h-[3px] bg-gradient-to-r from-[#2dd4bf] via-[#38bdf8] to-[#a78bfa]"
      />

      {/* Ambient glows — the same radial gradients as the landing's
          body::before, as a fixed layer behind the content. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            "radial-gradient(600px 400px at 85% 15%, rgba(45,212,191,.10), transparent 60%), radial-gradient(700px 500px at 10% 85%, rgba(167,139,250,.08), transparent 60%)",
        }}
      />

      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070b14]/80 pt-safe backdrop-blur-md">
        <div className="relative z-10 mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="font-grotesk text-lg font-bold tracking-tight text-mist">
              💊 Rx<em className="not-italic text-accent">Sentinel</em>
            </span>
          </Link>
          <nav className="flex items-center gap-1 text-sm font-medium">
            {NAV.map((item) => {
              const isActive = item.key === active;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`min-h-11 rounded-full px-4 py-2 transition ${
                    isActive
                      ? "bg-accent/12 text-accent ring-1 ring-accent/35"
                      : "text-fog hover:bg-white/5 hover:text-mist"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl px-4 pb-28 pt-8 sm:px-6 md:pb-12 print:pb-0">
        {children}
      </main>

      <footer className="relative z-10 mx-auto max-w-5xl px-4 pb-8 sm:px-6">
        <Disclaimer variant="dark" />
      </footer>
    </div>
  );
}
