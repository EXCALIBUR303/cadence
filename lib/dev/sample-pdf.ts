const PROSE = [
  "The entropy of an isolated system never decreases over time.",
  "For a reversible process the change in entropy equals dQ divided by T.",
  "The Clausius inequality states that the cyclic integral of dQ/T is at most zero.",
  "A heat engine cannot convert all absorbed heat into work in a cycle.",
  "Carnot efficiency depends only on the two reservoir temperatures.",
  "Irreversibilities such as friction always generate entropy.",
  "Free expansion of an ideal gas is irreversible but does no work.",
  "The third law fixes the entropy of a perfect crystal at absolute zero.",
];

/**
 * Builds a small valid multi-page PDF (Helvetica text) in memory — used by dev tools
 * and tests so uploads can be exercised without files on disk. Not for production data.
 * `prose` adds a block of selectable body text per page (Study Mode demos).
 * `marks` adds extra lines near the foot of chosen pages (1-based); a line given as several
 * pieces is drawn as one line whose pieces alternate fonts, so pdf.js keeps them as separate
 * text items (and the text layer as separate spans) with no space between them.
 */
export function makeSamplePdf(opts: {
  title: string;
  pages: number;
  prose?: boolean;
  marks?: Record<number, Array<string | string[]>>;
}): Uint8Array {
  const { pages } = opts;
  // Offsets are computed from string lengths, which only equals byte length for ASCII,
  // so non-ASCII is transliterated (dashes → "-", anything else → "?").
  const ascii = (s: string) => s.replace(/[\u2010-\u2015]/g, "-").replace(/[^\x20-\x7e]/g, "?");
  const title = ascii(opts.title);
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const objects: string[] = [];
  // 1 catalog, 2 pages, 3 font, then per page: content, page
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  const kids: string[] = [];
  const pageObjs: string[] = [];
  for (let i = 0; i < pages; i++) {
    const contentNo = 4 + i * 2;
    const pageNo = contentNo + 1;
    kids.push(`${pageNo} 0 R`);
    const stream =
      `BT /F1 28 Tf 72 700 Td (${esc(title)}) Tj ET\n` +
      `BT /F1 16 Tf 72 660 Td (Page ${i + 1} of ${pages}) Tj ET\n` +
      `0.55 0.55 1 rg 72 560 ${200 + ((i * 40) % 220)} 12 re f 0 g\n` +
      `BT /F1 12 Tf 72 520 Td (Sample notes for testing Cadence uploads and thumbnails.) Tj ET` +
      (opts.prose
        ? "\n" +
          Array.from({ length: 18 }, (_, l) => `BT /F1 12 Tf 72 ${480 - l * 22} Td (${esc(PROSE[(i + l) % PROSE.length])}) Tj ET`).join("\n")
        : "") +
      (opts.marks?.[i + 1] ?? [])
        .map((line, l) => {
          const pieces = (Array.isArray(line) ? line : [line]).map((s, k) => `/F${(k % 2) + 1} 12 Tf (${esc(ascii(s))}) Tj`);
          return `\nBT 72 ${84 - l * 18} Td ${pieces.join(" ")} ET`;
        })
        .join("");
    pageObjs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    pageObjs.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentNo} 0 R /Resources << /Font << /F1 3 0 R /F2 ${
        4 + pages * 2
      } 0 R >> >> >>`,
    );
  }
  objects.push(`<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages} >>`);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  objects.push(...pageObjs);
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>");

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
