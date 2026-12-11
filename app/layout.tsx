import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";

// Fonts are SELF-HOSTED (public/fonts + app/fonts.css). next/font/
// google fetched the families during the build and failed on the host
// ("Cannot read properties of null" in the Google loader), and a
// runtime <link> to fonts.googleapis.com did not load in every
// environment. Local woff2 files remove both dependencies; the CSS
// stacks in globals.css still provide system fallbacks.

export const metadata: Metadata = {
  title: "RxSentinel — Medicine Safety Check",
  description:
    "প্রেসক্রিপশন বা ওষুধের প্যাকেটের ছবি স্ক্যান করে মিথস্ক্রিয়া, একই উপাদান, মাত্রা ও মেয়াদ যাচাই করুন।",
  appleWebApp: {
    capable: true,
    title: "RxSentinel",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a1120",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="bn">
      <body className="min-h-screen bg-ink-50 font-sans text-ink-900 antialiased">
        {children}
      </body>
    </html>
  );
}
