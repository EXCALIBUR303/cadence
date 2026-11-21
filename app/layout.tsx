import type { Metadata } from "next";
import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Providers } from "@/components/providers";
import { skyCore } from "@/lib/theme/sky-core";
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
 * Runs before first paint so there is no theme/motion flash. Mirrors `migratePrefs` and
 * `resolveTheme` in lib/prefs.ts: a saved Light/Dark wins; otherwise (and on a first visit)
 * Auto follows the sun, using the same `skyCore` the app uses (inlined from its source).
 */
const prefsScript = `(function(){var e=document.documentElement;try{
var s=JSON.parse(localStorage.getItem("cadence:prefs")||"{}");
var m=s.mode==="auto"||s.mode==="dark"||s.mode==="light"?s.mode:(s.theme==="dark"||s.theme==="light"?s.theme:"auto");
var t=m;
if(m==="auto"){var n=Date.now(),L=s.location,k=(${skyCore.toString()})(n,L?L.lat:null,L?L.lon:null);
if(s.hold&&n<s.hold.until){t=s.hold.theme;e.dataset.sky="held"}else{t=k.dark?"dark":"light";e.dataset.sky=k.phase;for(var p in k.vars)e.style.setProperty(p,k.vars[p])}}
var r=typeof s.reducedMotion==="boolean"?s.reducedMotion:matchMedia("(prefers-reduced-motion: reduce)").matches;
e.dataset.theme=t;if(r)e.dataset.motion="reduced";
if(s.accent&&/^(terracotta|rose|teal)$/.test(s.accent))e.dataset.accent=s.accent;
}catch(_){e.dataset.theme="light"}})();`;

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
