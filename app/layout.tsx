import type { Metadata } from "next";
import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Providers } from "@/components/providers";
import "./globals.css";

// Fully self-hosted: no network access needed at build or runtime.
// GeistSans/GeistMono expose --font-geist-sans / --font-geist-mono.
const instrumentSerif = localFont({
  variable: "--font-instrument-serif",
  display: "swap",
  src: [
    { path: "./fonts/instrument-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
});

export const metadata: Metadata = {
  title: "Cadence",
  description: "A study platform that runs on the rhythm of your week.",
};

/** Runs before first paint so there is no theme/motion flash. */
const prefsScript = `(function(){try{
var s=JSON.parse(localStorage.getItem("cadence:prefs")||"{}");
var t=s.theme||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");
var r=typeof s.reducedMotion==="boolean"?s.reducedMotion:matchMedia("(prefers-reduced-motion: reduce)").matches;
var e=document.documentElement;e.dataset.theme=t;if(r)e.dataset.motion="reduced";
if(s.accent&&s.accent!=="iris"&&/^(terracotta|rose|teal)$/.test(s.accent))e.dataset.accent=s.accent;
}catch(_){document.documentElement.dataset.theme="dark"}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: prefsScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
