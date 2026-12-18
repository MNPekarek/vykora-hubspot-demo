import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { brand } from "@/lib/form/config";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: `${brand.name} · HubSpot integration demo`,
  description:
    "Multi-step form in Next.js that syncs contacts, companies and deals to HubSpot without duplicates, plus a signed HubSpot webhook back to the app.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="border-b border-border bg-surface">
          <nav className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4 text-sm">
            <Link href="/" className="font-semibold tracking-tight">
              {brand.name}
            </Link>
            <div className="flex gap-5 text-muted">
              <Link href="/request" className="hover:text-foreground">
                Request a quote
              </Link>
              <Link href="/activity" className="hover:text-foreground">
                Live activity
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10">{children}</main>
        <footer className="border-t border-border py-6 text-center text-xs text-muted">
          {brand.note} Built by{" "}
          <a href="https://vykora.com" className="underline hover:text-foreground">
            Vykora
          </a>
          .
        </footer>
      </body>
    </html>
  );
}
