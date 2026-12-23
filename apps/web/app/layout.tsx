import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { hydrateStore } from "@/lib/store";
import "./globals.css";

const serif = Fraunces({ subsets: ["latin"], variable: "--font-serif", display: "swap" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Posternia", template: "%s · Posternia" },
  description: "The local business marketing planner for community groups around Magnolia, Texas.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await hydrateStore();
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
