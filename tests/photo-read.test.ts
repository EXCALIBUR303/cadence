import { describe, expect, it } from "vitest";
import type { Subject, TimetableSlot } from "@/lib/db/types";
import { rectQuad, solveHomography, type Quad } from "@/lib/schedule/homography";
import { cleanWord, readPhotoWords, splitRoom, type OcrWord, type PhotoGrid } from "@/lib/schedule/photo-read";
import { cellShades, eraseGridLines, rectify, toGray, type Gray } from "@/lib/schedule/rectify";

/**
 * Stage 11: reading a timetable photo (PLAN_V2 §3.7), the parts with no OCR in them: the photo is
 * straightened onto the grid and its ruled lines painted out, and the words then found in each
 * grid cell become suggested classes.
 */

const subject = (id: string, name: string, extra: Partial<Subject> = {}): Subject => ({ id, semesterId: "sem", name, color: "subject-1", glyph: "book", order: 0, archived: false, createdAt: 0, updatedAt: 0, ...extra });
const SUBJECTS = [
  subject("thermo", "Thermodynamics"),
  subject("ds", "Data Structures", { aliases: ["dsa"] }),
  subject("sig", "Signals & Systems"),
  subject("maths", "Engineering Maths"),
  subject("dl", "Digital Logic"),
  subject("oop", "Object-Oriented Programming"),
];

// the week grid: Mon–Sat, 100 px columns, 56 px hours from 08:00 to 18:00
const GRID: PhotoGrid = { width: 600, height: 560, days: [1, 2, 3, 4, 5, 6], rowH: 56, startMin: 8 * 60 };

/** A word where a printed cell would have it: (day column, hour row, line within the cell), in grid px. */
function word(text: string, col: number, row: number, opts: { line?: number; x?: number; confidence?: number } = {}): OcrWord {
  const x = col * 100 + 12 + (opts.x ?? 0) * 100;
  const y = row * 56 + 10 + (opts.line ?? 0) * 18;
  return { text, confidence: opts.confidence ?? 90, bbox: { x0: x, y0: y, x1: x + 40, y1: y + 14 } };
}

let n = 0;
const read = (words: OcrWord[], slots: TimetableSlot[] = []) => readPhotoWords(words, { grid: GRID, subjects: SUBJECTS, slots, makeId: () => `r${++n}` });
const facts = (rows: ReturnType<typeof read>["rows"]) => rows.map((r) => [r.dayOfWeek, r.start, r.end, r.subject, r.kind, r.room ?? null, r.include]);

describe("words in the grid's cells become classes", () => {
  it("each cell's words become one class at that day and hour", () => {
    const { rows } = read([
      word("Data", 0, 1),
      word("Structures", 0, 1, { x: 0.35 }),
      word("Maths", 0, 3),
      word("Signals", 1, 2),
      word("OOP", 4, 1),
      word("Digital", 2, 7),
      word("Logic", 2, 7, { x: 0.3 }),
    ]);
    expect(facts(rows)).toEqual([
      [1, "09:00", "10:00", "ds", "lecture", null, true],
      [1, "11:00", "12:00", "maths", "lecture", null, true],
      [2, "10:00", "11:00", "sig", "lecture", null, true],
      [3, "15:00", "16:00", "dl", "lecture", null, true],
      [5, "09:00", "10:00", "oop", "lecture", null, true],
    ]);
  });

  it("a wrapped kind or room line, and the same label in the next hour, lengthen the class", () => {
    const { rows } = read([
      word("Thermo", 0, 6),
      word("Lab", 0, 7), // its second line fell into the next hour
      word("DSA", 3, 2),
      word("DSA", 3, 3), // printed in both hours
      word("Maths", 1, 4),
      word("LT-1", 1, 4, { line: 1 }), // a room on the cell's second line
    ]);
    expect(facts(rows)).toEqual([
      [1, "14:00", "16:00", "thermo", "lab", null, true],
      [2, "12:00", "13:00", "maths", "lecture", "LT-1", true],
      [4, "10:00", "12:00", "ds", "lecture", null, true],
    ]);
  });

  it("times, day names, smudges and words off the grid are left out, and say so", () => {
    const out = read([
      word("09:00", 0, 1),
      word("Monday", 0, 0),
      word("Signals", 1, 2, { confidence: 20 }),
      word("|", 2, 2),
      { text: "Timetable", confidence: 95, bbox: { x0: 200, y0: -40, x1: 300, y1: -20 } }, // above the grid
      word("OOP", 4, 1),
    ]);
    expect(facts(out.rows)).toEqual([[5, "09:00", "10:00", "oop", "lecture", null, true]]);
    expect(out.words.map((w) => w.rowId === null)).toEqual([true, true, true, true, true, false]);
  });

  it("a cell naming no subject is suggested unticked; one already in the week is unticked with a note", () => {
    const existing: TimetableSlot[] = [{ id: "x", semesterId: "sem", subjectId: "oop", dayOfWeek: 5, start: "09:00", end: "10:00", kind: "lecture", weekFilter: "all" }];
    const { rows } = read([word("Choir", 2, 0), word("OOP", 4, 1)], existing);
    expect(rows.map((r) => [r.label, r.include, r.notes[0]])).toEqual([
      ["Choir", false, "Couldn’t tell the subject: tick it and choose one"],
      ["OOP", false, "Already in your week"],
    ]);
  });
});

describe("straightening the photo onto the grid", () => {
  // a 200 × 150 photo, white, with a dark 20 × 20 square at (120, 60)–(140, 80)
  const photo: Gray = { width: 200, height: 150, data: new Uint8ClampedArray(200 * 150).fill(255) };
  for (let y = 60; y < 80; y++) for (let x = 120; x < 140; x++) photo.data[y * 200 + x] = 0;

  it("draws the photo square in grid space through the alignment, taken at an angle", () => {
    // the photo's corners sit on the grid as a slanted quad (a photo taken at an angle)
    const corners: Quad = [
      { x: 10, y: 20 },
      { x: 410, y: 0 },
      { x: 430, y: 330 },
      { x: 0, y: 310 },
    ];
    const gridToPhoto = solveHomography(corners, rectQuad(200, 150))!;
    const page = rectify(photo, gridToPhoto, { width: 450, height: 340 }, 1);
    expect([page.width, page.height]).toEqual([450, 340]);
    // where the square's centre (130, 70) lands on the grid
    const toGrid = solveHomography(rectQuad(200, 150), corners)!;
    const c = { x: (toGrid[0] * 130 + toGrid[1] * 70 + toGrid[2]) / (toGrid[6] * 130 + toGrid[7] * 70 + 1), y: (toGrid[3] * 130 + toGrid[4] * 70 + toGrid[5]) / (toGrid[6] * 130 + toGrid[7] * 70 + 1) };
    expect(page.data[Math.round(c.y) * page.width + Math.round(c.x)]).toBeLessThan(40);
    // far from it, and outside the photo, white
    expect(page.data[100 * page.width + 60]).toBe(255);
    expect(page.data[335 * page.width + 445]).toBe(255);
  });

  it("scales up, and paints the grid's lines out", () => {
    const page = rectify(photo, solveHomography(rectQuad(200, 150), rectQuad(200, 150))!, { width: 200, height: 150 }, 2);
    expect([page.width, page.height]).toEqual([400, 300]);
    expect(page.data[140 * 400 + 260]).toBeLessThan(40); // the square, at twice the size
    // a black page with a 2-column, 50 px-row grid: after erasing, the lines are white and the cells still black
    const black: Gray = { width: 400, height: 300, data: new Uint8ClampedArray(400 * 300) };
    eraseGridLines(black, { cols: 2, rowH: 50 }, 2, 4);
    expect(black.data[150 * 400 + 200]).toBe(255); // the middle column line
    expect(black.data[100 * 400 + 50]).toBe(255); // the 50 px row line (100 px at ×2)
    expect(black.data[50 * 400 + 100]).toBe(0); // inside a cell
  });

  it("gray from RGBA", () => {
    expect([...toGray(new Uint8ClampedArray([255, 0, 0, 255, 255, 255, 255, 255]), 2, 1).data]).toEqual([76, 255]);
  });
});

describe("label clean-up", () => {
  it("strips OCR punctuation and splits off a trailing room", () => {
    expect(cleanWord("“Maths,")).toBe("Maths");
    expect(cleanWord("(Lab)")).toBe("(Lab)");
    expect(splitRoom("Data Structures LT-1")).toEqual({ label: "Data Structures", room: "LT-1" });
    expect(splitRoom("Signals Room 104")).toEqual({ label: "Signals", room: "104" });
    expect(splitRoom("EC201")).toEqual({ label: "EC201" });
  });
});

describe("tinted class blocks", () => {
  it("cell shades are medians, so a cell's text doesn't darken it", () => {
    // 2 columns × 3 rows of 50 px (scale 1): column 0 rows 0–1 tinted 230 (row 0 has some black text), the rest paper
    const img: Gray = { width: 200, height: 150, data: new Uint8ClampedArray(200 * 150).fill(250) };
    for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) img.data[y * 200 + x] = 230;
    for (let y = 15; y < 25; y++) for (let x = 15; x < 60; x++) img.data[y * 200 + x] = 0;
    const shades = cellShades(img, { cols: 2, rowH: 50 }, 1);
    expect(shades).toEqual([
      [230, 230, 250],
      [250, 250, 250],
    ]);
  });

  it("an empty cell tinted like the class above extends it; paper or another tint stops it", () => {
    const shades = [
      [250, 232, 233, 250, 250, 250, 250, 250, 250, 250], // Mon: a tinted block at 09:00–11:00
      [250, 250, 250, 250, 250, 250, 250, 250, 250, 250],
      [250, 250, 250, 250, 250, 250, 250, 250, 250, 250],
      [250, 250, 250, 250, 210, 232, 250, 250, 250, 250], // Thu: two different tints back to back
      [250, 250, 250, 250, 250, 250, 250, 250, 250, 250],
      [250, 250, 250, 250, 250, 250, 250, 250, 250, 250],
    ];
    const { rows } = readPhotoWords([word("DSA", 0, 1), word("Maths", 3, 4), word("OOP", 4, 1)], { grid: GRID, shades, subjects: SUBJECTS, slots: [], makeId: () => `s${++n}` });
    expect(rows.map((r) => [r.dayOfWeek, r.start, r.end])).toEqual([
      [1, "09:00", "11:00"],
      [4, "12:00", "13:00"],
      [5, "09:00", "10:00"], // untinted: stays an hour
    ]);
  });
});
