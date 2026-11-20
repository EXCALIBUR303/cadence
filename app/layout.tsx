import type { Metadata } from "next";
import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Providers } from "@/components/providers";
import "./globals.css";

// Fully self-hosted: no network access needed at build or runtime.
// GeistSans/GeistMono expose --font-geist-sans / --font-geist-mono.
// Newsreader (OFL, from @fontsource-variable/newsreader): the one serif, variable in
// weight (200-800) and optical size, so the 64px greeting and an 18px row title both
// get the cut drawn for their size. Replaces Instrument Serif.
const newsreader = localFont({
  variable: "--font-newsreader",
  display: "swap",
  src: [
    { path: "./fonts/newsreader-latin-opsz-normal.woff2", weight: "200 800", style: "normal" },
    { path: "./fonts/newsreader-latin-opsz-italic.woff2", weight: "200 800", style: "italic" },
  ],
});

export const metadata: Metadata = {
  title: "Cadence",
  description: "A study platform that runs on the rhythm of your week.",
};

/**
 * Runs before first paint so there is no theme/motion flash. A saved theme always wins;
 * a first visit gets the light "Parchment" theme (the Almanac identity), not the OS scheme.
 */
const prefsScript = `(function(){try{
var s=JSON.parse(localStorage.getItem("cadence:prefs")||"{}");
var t=s.theme==="dark"||s.theme==="light"?s.theme:"light";
var r=typeof s.reducedMotion==="boolean"?s.reducedMotion:matchMedia("(prefers-reduced-motion: reduce)").matches;
var e=document.documentElement;e.dataset.theme=t;if(r)e.dataset.motion="reduced";
if(s.accent&&s.accent!=="iris"&&/^(terracotta|rose|teal)$/.test(s.accent))e.dataset.accent=s.accent;
}catch(_){document.documentElement.dataset.theme="light"}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} ${newsreader.variable} h-full antialiased`}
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
