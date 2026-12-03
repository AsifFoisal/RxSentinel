import Link from "next/link";
import Disclaimer from "@/components/Disclaimer";

// The app shell: sticky light header, centred main, disclaimer footer.
// The landing (/) has its own dark shell and does not use this layout.
export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-ink-100 bg-white/85 pt-safe backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink-900 font-display text-sm font-bold text-white shadow-soft">
              Rx
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-ink-900">
              RxSentinel
            </span>
          </Link>
          <nav className="flex items-center gap-1 text-sm font-medium">
            <Link
              href="/scan"
              className="min-h-11 rounded-full px-4 py-2 text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
            >
              স্ক্যান
            </Link>
            <Link
              href="/reconcile"
              className="min-h-11 rounded-full px-4 py-2 text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
            >
              মিলান
            </Link>
            <Link
              href="/admin"
              className="min-h-11 rounded-full px-4 py-2 text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
            >
              অ্যাডমিন
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-8 sm:px-6 md:pb-12 print:pb-0">
        {children}
      </main>
      <footer className="mx-auto max-w-5xl px-4 pb-8 sm:px-6">
        <Disclaimer />
      </footer>
    </>
  );
}
