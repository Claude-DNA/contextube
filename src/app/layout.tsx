import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { PRODUCT_TITLE, PRODUCT_DESCRIPTION } from "@/lib/product";
import { Nav, Footer } from "@/components/Nav";
import "./globals.css";

const SITE = (process.env.SITE_URL ?? "https://contextube.ai").replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: PRODUCT_TITLE, template: "%s — ConteXtube" },
  description: PRODUCT_DESCRIPTION,
  openGraph: { title: PRODUCT_TITLE, description: PRODUCT_DESCRIPTION, siteName: "ConteXtube", type: "website" },
  alternates: { types: { "application/json": "/.well-known/contextube-guide.json", "text/plain": "/llms.txt" } },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className={`${GeistSans.variable} ${GeistMono.variable} font-sans antialiased bg-black`}>
        <div className="min-h-screen bg-black text-white flex flex-col">
          <Nav />
          <main className="flex-1">{children}</main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
