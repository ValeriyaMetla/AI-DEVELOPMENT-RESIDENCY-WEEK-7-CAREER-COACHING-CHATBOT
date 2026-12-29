import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Self-hosted (next/font/local) so the production build never fetches from Google at
// build time: a Google Fonts fetch was failing Vercel builds. These are the latin
// variable woff2 files (weights 400-500) pulled from Google Fonts, served from the repo.
const serif = localFont({
  src: "./fonts/fraunces-latin.woff2",
  weight: "400 500",
  style: "normal",
  variable: "--font-serif",
  display: "swap",
});

const sans = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "400 500",
  style: "normal",
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Career Coaching Chatbot",
  description:
    "An AI career coach that works from real U.S. labor data to help you find work that fits.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
