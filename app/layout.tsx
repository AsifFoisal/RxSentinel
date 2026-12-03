import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Inter, Sora, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-sora",
  display: "swap",
  weight: ["600", "700", "800"],
});

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  variable: "--font-hind-siliguri",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

// The landing's English display font.
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
  weight: ["400", "500", "700"],
});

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
      <body
        className={`${inter.variable} ${sora.variable} ${hindSiliguri.variable} ${spaceGrotesk.variable} min-h-screen bg-ink-50 font-sans text-ink-900 antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
