import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Downloaded at build time and served by the app itself: no request to
// Google when the page opens.
const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans", // headings
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter", // body text
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Salvaí",
  description: "Seus materiais da faculdade, organizados.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${plusJakartaSans.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
