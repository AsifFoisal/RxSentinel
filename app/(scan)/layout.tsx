import Link from "next/link";
import Disclaimer from "@/components/Disclaimer";

// Dark shell for the dedicated scan page — matches the landing's
// look (night background, ambient glows, teal accent). No Three.js
// here: the scan flow is the focus and the page must stay fast.
// The light (app) shell now serves reconcile + admin only.
export default function ScanLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-night text-mist">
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
            <Link
              href="/scan"
              className="min-h-11 rounded-full px-4 py-2 text-fog transition hover:bg-white/5 hover:text-mist"
            >
              স্ক্যান
            </Link>
            <Link
              href="/reconcile"
              className="min-h-11 rounded-full px-4 py-2 text-fog transition hover:bg-white/5 hover:text-mist"
            >
              মিলান
            </Link>
            <Link
              href="/admin"
              className="min-h-11 rounded-full px-4 py-2 text-fog transition hover:bg-white/5 hover:text-mist"
            >
              অ্যাডমিন
            </Link>
          </nav>
        </div>
      </header>
      <main className="relative z-10 mx-auto max-w-5xl px-4 pb-28 pt-8 sm:px-6 md:pb-12 print:pb-0">
        {children}
      </main>
      <footer className="relative z-10 mx-auto max-w-5xl px-4 pb-8 sm:px-6">
        <Disclaimer />
      </footer>
    </div>
  );
}
