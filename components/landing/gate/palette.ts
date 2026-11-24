"use client";

import { useEffect, useState } from "react";
import { Color } from "three";

/**
 * Read a CSS colour (any syntax the browser understands, including relative `oklch(from …)` and
 * `color-mix`) as a three.js colour: the browser resolves it, a 1 px canvas turns it into RGB.
 */
let probe: CanvasRenderingContext2D | null = null;
let swatch: HTMLElement | null = null;
export function cssColor(name: string, fallback = "#888888"): Color {
  if (typeof document === "undefined") return new Color(fallback);
  // a custom property is returned as written (`oklch(from var(--text) …)`): let the browser resolve it by using it as a real colour
  swatch ??= Object.assign(document.createElement("span"), { ariaHidden: "true" });
  swatch.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;color:${fallback}`;
  swatch.style.color = `var(${name}, ${fallback})`;
  document.documentElement.appendChild(swatch);
  const resolved = getComputedStyle(swatch).color;
  swatch.remove();
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!probe) return new Color(fallback);
  probe.canvas.width = probe.canvas.height = 1;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = resolved; // modern syntaxes (oklch, color(srgb …)) are accepted
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return new Color().setRGB(r / 255, g / 255, b / 255, "srgb");
}

export type GatePalette = {
  dark: boolean;
  bg: Color;
  stone: Color;
  paper: Color;
  ground: Color;
  sun: Color;
  moon: Color;
  lamp: Color;
};

function read(): GatePalette {
  const dark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
  const bg = cssColor("--bg", "#f6f1e9");
  return {
    dark,
    bg,
    stone: cssColor("--surface-3", "#d9cfc0"),
    paper: cssColor("--surface-2", "#e9e1d3"),
    ground: cssColor("--surface-1", "#f2ece1"),
    sun: cssColor("--sunlight", "#f4c27a"),
    moon: new Color("#b9c8ee"),
    lamp: cssColor("--urgency-near", "#e0a24a"),
  };
}

/** The scene's colours from the page's own tokens, read at mount and again when the theme changes (light, dark, or the Auto palette moving on). */
export function useGatePalette(): GatePalette {
  const [palette, setPalette] = useState<GatePalette>(() => read());
  useEffect(() => {
    const mo = new MutationObserver(() => setPalette(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style", "data-accent"] });
    return () => mo.disconnect();
  }, []);
  return palette;
}
