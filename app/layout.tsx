import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Career Coaching Chatbot",
  description:
    "Explore careers and what they require — grounded only in the U.S. Department of Labor O*NET dataset.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
