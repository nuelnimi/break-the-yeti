import type { Metadata, Viewport } from "next";
import { Funnel_Display, Funnel_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const display = Funnel_Display({ subsets: ["latin"], variable: "--font-funnel-display" });
const text = Funnel_Sans({ subsets: ["latin"], variable: "--font-funnel-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Yeti Leash: give an AI your money, keep it on a leash",
  description: "A vault on Sui that lets an AI agent trade your money but never take more than you allow. Try to rob ours.",
};
export const viewport: Viewport = { themeColor: "#fbfbfa" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${mono.variable}`}>
      {/* Browser extensions add attributes to body before React loads. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
