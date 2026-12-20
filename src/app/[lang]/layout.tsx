
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import localFont from "next/font/local";

import "../globals.css";

import {
  getDirection,
  isLocale,
  locales,
} from "@/lib/i18n/config";

const geistSans = localFont({
  src: "../fonts/geist-latin.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
});

const geistMono = localFont({
  src: "../fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "ZK Educational Complex | Global Education",
  description:
    "Discover international educational opportunities, university admissions and study abroad guidance with ZK Educational Complex.",
};

export function generateStaticParams() {
  return locales.map((lang) => ({
    lang,
  }));
}

export default async function RootLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  const { lang } = await params;

  if (!isLocale(lang)) {
    notFound();
  }

  return (
    <html
      lang={lang}
      dir={getDirection(lang)}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
