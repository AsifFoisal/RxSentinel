import type { Metadata } from "next";
import "./landing.css";

export const metadata: Metadata = {
  title: "RxSentinel — ওষুধের নিরাপত্তা, এক স্ক্যানে",
};

// The landing has its own dark shell — no app header/main/footer.
export default function LandingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
