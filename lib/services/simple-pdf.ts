/**
 * Minimal, dependency-free PDF writer for plain-text reports (Helvetica, US Letter).
 * Keeps exports working without a paid or heavyweight rendering service.
 */

function esc(s: string): string {
  // Latin-1 only; replace anything else so the built-in font can render it.
  const safe = s.replace(/[\u2013\u2014]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
  return safe.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrap(line: string, max = 95): string[] {
  if (line.length <= max) return [line];
  const out: string[] = [];
  let rest = line;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(" ", max);
    if (cut <= 0) cut = max;
    out.push(rest.slice(0, cut));
    rest = "  " + rest.slice(cut).trimStart();
  }
  out.push(rest);
  return out;
}

export type PdfLine = string | { text: string; bold?: boolean; size?: number };

export function textPdf(lines: PdfLine[]): Uint8Array {
  const items = lines.flatMap((l) => {
    const o = typeof l === "string" ? { text: l } : l;
    return wrap(o.text).map((t) => ({ text: t, bold: !!o.bold, size: o.size ?? 10 }));
  });
  const pages: (typeof items)[] = [];
  let cur: typeof items = [];
  let y = 0;
  for (const it of items) {
    const h = it.size + 4;
    if (y + h > 700) { pages.push(cur); cur = []; y = 0; }
    cur.push(it);
    y += h;
  }
  pages.push(cur);

  const objs: string[] = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  const kids: string[] = [];
  pages.forEach((pg, i) => {
    const pageId = 5 + i * 2;
    const contentId = pageId + 1;
    kids.push(`${pageId} 0 R`);
    let yy = 750;
    let stream = "";
    for (const it of pg) {
      stream += `BT /${it.bold ? "F2" : "F1"} ${it.size} Tf 50 ${yy} Td (${esc(it.text)}) Tj ET\n`;
      yy -= it.size + 4;
    }
    stream += `BT /F1 8 Tf 50 30 Td (Page ${i + 1} of ${pages.length}) Tj ET\n`;
    objs[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objs[contentId] = `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}endstream`;
  });
  objs[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = Buffer.byteLength(out, "latin1");
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}
