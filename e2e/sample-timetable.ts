import type { Page } from "@playwright/test";

/**
 * The sample timetable photo for the Trace and photo-reading e2e (PLAN_V2 stages 9 and 11): a
 * printed Mon–Fri, 08:00–18:00 timetable with twelve classes, "photographed" slightly rotated and
 * skewed on a desk, with a little grain. Drawn in the page (a canvas) so the test needs no files.
 */

/** The twelve classes, as the seeded subjects they should be read as. */
export const SAMPLE_CLASSES: Array<{ day: number; start: string; lines: string[]; span?: number; subject: string }> = [
  { day: 1, start: "09:00", lines: ["Data Structures", "LT-1"], subject: "Data Structures" },
  { day: 1, start: "11:00", lines: ["Maths"], subject: "Engineering Maths" },
  { day: 1, start: "14:00", lines: ["Thermo", "Lab"], span: 2, subject: "Thermodynamics" },
  { day: 2, start: "10:00", lines: ["Signals"], subject: "Signals & Systems" },
  { day: 2, start: "12:00", lines: ["OOP"], subject: "Object-Oriented Programming" },
  { day: 2, start: "15:00", lines: ["Digital Logic"], subject: "Digital Logic" },
  { day: 3, start: "09:00", lines: ["Data Structures"], subject: "Data Structures" },
  { day: 3, start: "11:00", lines: ["Environmental", "Sci"], subject: "Environmental Sci" },
  { day: 4, start: "10:00", lines: ["Maths", "B204"], subject: "Engineering Maths" },
  { day: 4, start: "13:00", lines: ["DL Lab"], span: 2, subject: "Digital Logic" },
  { day: 5, start: "09:00", lines: ["OOP"], subject: "Object-Oriented Programming" },
  { day: 5, start: "11:00", lines: ["Signals"], subject: "Signals & Systems" },
];

export interface SamplePhoto {
  buffer: Buffer;
  width: number;
  height: number;
  /** where the printed body (Mon–Fri × 08:00–18:00) sits in the photo: TL, TR, BR, BL */
  body: Array<{ x: number; y: number }>;
}

export async function samplePhoto(page: Page): Promise<SamplePhoto> {
  const out = await page.evaluate((classes) => {
    // ---- the printed sheet
    const X0 = 150;
    const Y0 = 170;
    const COL = 240;
    const ROW = 80;
    const sheet = document.createElement("canvas");
    sheet.width = X0 + COL * 5 + 50;
    sheet.height = Y0 + ROW * 10 + 30;
    const g = sheet.getContext("2d")!;
    g.fillStyle = "#fbfaf6";
    g.fillRect(0, 0, sheet.width, sheet.height);
    g.fillStyle = "#1e1e1e";
    g.font = "bold 34px Arial, Helvetica, sans-serif";
    g.fillText("Semester 4 Timetable", X0, 72);
    g.font = "bold 26px Arial, Helvetica, sans-serif";
    ["Mon", "Tue", "Wed", "Thu", "Fri"].forEach((d, i) => g.fillText(d, X0 + i * COL + 92, Y0 - 22));
    g.font = "22px Arial, Helvetica, sans-serif";
    for (let h = 0; h <= 10; h++) g.fillText(`${String(8 + h).padStart(2, "0")}:00`, 44, Y0 + h * ROW + 8);
    for (const c of classes) {
      const col = c.day - 1;
      const row = Number(c.start.slice(0, 2)) - 8;
      const span = c.span ?? 1;
      g.fillStyle = "#e6edf7";
      g.fillRect(X0 + col * COL, Y0 + row * ROW, COL, ROW * span);
      g.fillStyle = "#14171c";
      c.lines.forEach((line, k) => {
        g.font = k === 0 ? "bold 26px Arial, Helvetica, sans-serif" : "22px Arial, Helvetica, sans-serif";
        g.fillText(line, X0 + col * COL + 14, Y0 + row * ROW + 32 + k * 30);
      });
    }
    g.strokeStyle = "#8a8f98";
    g.lineWidth = 2;
    for (let i = 0; i <= 5; i++) g.strokeRect(X0 + i * COL, Y0, 0, ROW * 10);
    for (let h = 0; h <= 10; h++) g.strokeRect(X0, Y0 + h * ROW, COL * 5, 0);

    // ---- the photo: the sheet on a desk, a little rotated and skewed, with grain
    const photo = document.createElement("canvas");
    photo.width = 1500;
    photo.height = 1100;
    const p = photo.getContext("2d")!;
    const desk = p.createLinearGradient(0, 0, photo.width, photo.height);
    desk.addColorStop(0, "#7d766b");
    desk.addColorStop(1, "#5f594f");
    p.fillStyle = desk;
    p.fillRect(0, 0, photo.width, photo.height);
    const th = -0.018;
    const k = 0.025;
    const [a, b, c, d, e, f] = [Math.cos(th), Math.sin(th), Math.cos(th) * k - Math.sin(th), Math.sin(th) * k + Math.cos(th), 48, 62];
    p.setTransform(a, b, c, d, e, f);
    p.drawImage(sheet, 0, 0);
    p.setTransform(1, 0, 0, 1, 0, 0);
    // deterministic grain
    const img = p.getImageData(0, 0, photo.width, photo.height);
    let seed = 7;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = ((seed >> 16) % 17) - 8;
      img.data[i] += n;
      img.data[i + 1] += n;
      img.data[i + 2] += n;
    }
    p.putImageData(img, 0, 0);
    const map = (x: number, y: number) => ({ x: a * x + c * y + e, y: b * x + d * y + f });
    return {
      dataUrl: photo.toDataURL("image/png"),
      width: photo.width,
      height: photo.height,
      body: [map(X0, Y0), map(X0 + COL * 5, Y0), map(X0 + COL * 5, Y0 + ROW * 10), map(X0, Y0 + ROW * 10)],
    };
  }, SAMPLE_CLASSES);
  return { buffer: Buffer.from(out.dataUrl.split(",")[1], "base64"), width: out.width, height: out.height, body: out.body };
}
