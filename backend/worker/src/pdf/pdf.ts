/**
 * Minimal, deterministic PDF 1.4 writer (no dependency): pages of text runs and rectangles,
 * embedded TrueType subset fonts (Identity-H, Type0/CIDFontType2, ToUnicode), FlateDecode streams.
 * Coordinates in the layout are top-left origin, in points (A4 = 595.28 x 841.89).
 */
import { parseTtf, subsetTtf, type Ttf, type Subset } from "./ttf";

export type Op =
  | { k: "t"; x: number; y: number; size: number; bold?: boolean; color?: string; text: string; tracking?: number }
  | { k: "r"; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; lw?: number; radius?: number }
  | { k: "l"; x1: number; y1: number; x2: number; y2: number; color: string; lw?: number };

export interface PdfPage { ops: Op[]; label?: string }
export interface Fonts { regular: Uint8Array; bold: Uint8Array }

export interface PdfResult { bytes: Uint8Array; fonts: string[]; sizes: number[] }

export const A4 = { w: 595.28, h: 841.89 };

function hex2(c: string) {
  const m = /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(c || "#000000");
  const n = m ? parseInt(m[1], 16) : 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((x) => x.toFixed(4));
}

function utf16hex(s: string) {
  let h = "";
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (cp > 0xffff) { const v = cp - 0x10000; h += (((v >> 10) + 0xd800) | 0).toString(16).padStart(4, "0") + ((v & 0x3ff) + 0xdc00).toString(16).padStart(4, "0"); }
    else h += cp.toString(16).toUpperCase().padStart(4, "0");
  }
  return h;
}

function toUnicodeCMap(sub: Subset) {
  let s = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n";
  const pairs: [number, number][] = [];
  for (const cp of sub.chars) pairs.push([sub.gid(cp), cp]);
  for (let i = 0; i < pairs.length; i += 100) {
    const part = pairs.slice(i, i + 100);
    s += `${part.length} beginbfchar\n` + part.map(([g, cp]) => `<${g.toString(16).toUpperCase().padStart(4, "0")}> <${utf16hex(String.fromCodePoint(cp))}>`).join("\n") + "\nendbfchar\n";
  }
  s += "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n";
  return s;
}

async function deflate(b: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream("deflate");
  const w = cs.writable.getWriter();
  w.write(b); w.close();
  const buf = new Uint8Array(await new Response(cs.readable).arrayBuffer());
  return buf;
}

const enc = (s: string) => new TextEncoder().encode(s);

export async function buildPdf(fontBytes: Fonts, pages: PdfPage[], meta: { title: string; author: string; subject?: string }): Promise<PdfResult> {
  const reg = parseTtf(fontBytes.regular), bold = parseTtf(fontBytes.bold);
  // 1) Collect all text, then subset.
  const all = pages.map((p) => p.ops.filter((o) => o.k === "t").map((o) => (o as any).text).join(" ")).join(" ");
  const text = all + " 0123456789/·—–’«»€:.,()xX%/+-";
  const sR = subsetTtf(reg, text), sB = subsetTtf(bold, text);
  const subs = [sR, sB];
  const sizes = new Set<number>();
  const fonts = new Set<string>(["Liberation Sans"]);
  const gidHex = (sub: Subset, s: string) => { let h = ""; for (const ch of s) h += sub.gid(ch.codePointAt(0)!).toString(16).padStart(4, "0"); return h; };
  // 2) Content streams
  const streams: Uint8Array[] = [];
  for (const p of pages) {
    const out: string[] = [];
    for (const o of p.ops) {
      if (o.k === "t") {
        sizes.add(o.size);
        const sub = o.bold ? sB : sR;
        const [r, g, b] = hex2(o.color || "#111111");
        const y = A4.h - o.y;
        let cmd = `BT /${o.bold ? "F2" : "F1"} ${o.size} Tf ${r} ${g} ${b} rg `;
        if (o.tracking) cmd += `${o.tracking} Tc `;
        cmd += `1 0 0 1 ${o.x.toFixed(2)} ${y.toFixed(2)} Tm <${gidHex(sub, o.text)}> Tj${o.tracking ? " 0 Tc" : ""} ET\n`;
        out.push(cmd);
      } else if (o.k === "r") {
        const [r, g, b] = hex2(o.fill || "#000000");
        const parts = [`q`];
        if (o.radius && o.radius > 0) {
          const k = 0.5523 * o.radius, x = o.x, yy = A4.h - o.y - o.h, w = o.w, h = o.h, rd = o.radius;
          parts.push(`${r} ${g} ${b} rg ${x + rd} ${yy} m ${x + w - rd} ${yy} l ${x + w - rd + k} ${yy} ${x + w} ${yy + rd - k} ${x + w} ${yy + rd} c ${x + w} ${yy + h - rd} l ${x + w} ${yy + h - rd + k} ${x + w - rd + k} ${yy + h} ${x + w - rd} ${yy + h} c ${x + rd} ${yy + h} l ${x + rd - k} ${yy + h} ${x} ${yy + h - rd + k} ${x} ${yy + h - rd} c ${x} ${yy + rd} l ${x} ${yy + rd - k} ${x + rd - k} ${yy} ${x + rd} ${yy} c f`);
        } else parts.push(`${r} ${g} ${b} rg ${o.x} ${(A4.h - o.y - o.h).toFixed(2)} ${o.w.toFixed(2)} ${o.h.toFixed(2)} re f`);
        if (o.stroke) {
          const [sr, sg, sb] = hex2(o.stroke);
          parts.push(`${sr} ${sg} ${sb} RG ${o.lw || 0.5} w`);
          if (o.radius) {
            const x = o.x, yy = A4.h - o.y - o.h, w = o.w, h = o.h, rd = o.radius, k = 0.5523 * rd;
            parts.push(`${x + rd} ${yy} m ${x + w - rd} ${yy} l ${x + w - rd + k} ${yy} ${x + w} ${yy + rd - k} ${x + w} ${yy + rd} c ${x + w} ${yy + h - rd} l ${x + w} ${yy + h - rd + k} ${x + w - rd + k} ${yy + h} ${x + w - rd} ${yy + h} c ${x + rd} ${yy + h} l ${x + rd - k} ${yy + h} ${x} ${yy + h - rd + k} ${x} ${yy + h - rd} c ${x} ${yy + rd} l ${x} ${yy + rd - k} ${x + rd - k} ${yy} ${x + rd} ${yy} c S`);
          } else parts.push(`${o.x} ${(A4.h - o.y - o.h).toFixed(2)} ${o.w.toFixed(2)} ${o.h.toFixed(2)} re S`);
        }
        parts.push("Q");
        out.push(parts.join(" ") + "\n");
      } else {
        const [r, g, b] = hex2(o.color);
        out.push(`q ${r} ${g} ${b} RG ${o.lw || 0.5} w ${o.x1} ${(A4.h - o.y1).toFixed(2)} m ${o.x2} ${(A4.h - o.y2).toFixed(2)} l S Q\n`);
      }
    }
    streams.push(await deflate(enc(out.join(""))));
  }
  // 3) Font file streams
  const fontStreams = await Promise.all(subs.map((s) => deflate(s.font)));
  // 4) Serialize
  const chunks: Uint8Array[] = [];
  let pos = 0;
  const offsets: number[] = [];
  const push = (b: Uint8Array | string) => { const u = typeof b === "string" ? enc(b) : b; chunks.push(u); pos += u.length; };
  const obj = (n: number, body: string) => { offsets[n] = pos; push(`${n} 0 obj\n${body}\nendobj\n`); };
  const objS = (n: number, dict: string, data: Uint8Array) => { offsets[n] = pos; push(`${n} 0 obj\n<< ${dict} /Length ${data.length} >>\nstream\n`); push(data); push("\nendstream\nendobj\n"); };
  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
  const nPages = pages.length;
    // IDs: 1 catalog, 2 pages, 3 F1, 4 F2, then per font: F1desc/F2desc/F1ffu/F2ffu/F1tu/F2tu -> 5.. let's compute dynamic
  const F = { F1: { d: 3, ff: 6, tu: 7 }, F2: { d: 4, ff: 9, tu: 10 } };
  const firstPage = 11;
  const pid = (i: number) => firstPage + i * 2;
  const total = firstPage + nPages * 2 + 1;
  obj(1, `<< /Type /Catalog /Pages 2 0 R >>`);
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${pid(i)} 0 R`).join(" ")}] /Count ${nPages} >>`);
  for (const [key, f, sub, stream] of [["F1", F.F1, sR, fontStreams[0]], ["F2", F.F2, sB, fontStreams[1]]] as const) {
    const scale = 1000 / sub.upem;
    const cap = Math.round(sub.capHeight * scale), asc = Math.round(sub.ascent * scale), desc = Math.round(sub.descent * scale);
    obj(f.d, `<< /Type /Font /Subtype /Type0 /BaseFont /${key === "F1" ? "LiberationSans" : "LiberationSans-Bold"} /Encoding /Identity-H /DescendantFonts [<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${key === "F1" ? "LiberationSans" : "LiberationSans-Bold"} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${f.ff - 1 + 0} 0 R /DW 500 /W [${widthArray(sub)}] >>] /ToUnicode ${f.tu} 0 R >>`);
    obj(f.ff - 1 + 0, `<< /Type /FontDescriptor /FontName /${key === "F1" ? "LiberationSans" : "LiberationSans-Bold"} /Flags 32 /FontBBox [${sub.bbox.map((x) => Math.round(x * scale)).join(" ")}] /ItalicAngle 0 /Ascent ${asc} /Descent ${desc} /CapHeight ${cap} /StemV 80 /FontFile2 ${f.ff} 0 R >>`);
    objS(f.ff, `/Length1 ${sub.font.length} /Filter /FlateDecode`, stream);
    objS(f.tu, `/Filter /FlateDecode`, await deflate(enc(toUnicodeCMap(sub))));
  }
  for (let i = 0; i < nPages; i++) {
    const label = pages[i].label ? " /Label " + JSON.stringify(pages[i].label) : "";
    void label;
    obj(pid(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 ${F.F1.d} 0 R /F2 ${F.F2.d} 0 R >> >> /Contents ${pid(i) + 1} 0 R >>`);
    objS(pid(i) + 1, `/Filter /FlateDecode`, streams[i]);
  }
  obj(total - 1, `<< /Title <${utf16hex(meta.title)}> /Author <${utf16hex(meta.author)}> /Producer (AI Coach Entretien Cadre) /Subject <${utf16hex(meta.subject || "")}> >>`);
  const xrefPos = pos;
  let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) xref += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info ${total - 1} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);
  const bytes = new Uint8Array(pos);
  let o = 0;
  for (const c of chunks) { bytes.set(c, o); o += c.length; }
  return { bytes, fonts: [...fonts], sizes: [...sizes].sort((a, b) => a - b) };
}

/** /W array for CIDFontType2: [cid [w1 w2 ...]] runs of consecutive CIDs. */
function widthArray(sub: Subset) {
  const scale = 1000 / sub.upem;
  const ws: number[] = [];
  for (let g = 0; g < sub.gwidths.length; g++) ws[g] = Math.round(sub.gwidths[g] * scale);
  const parts: string[] = [];
  let i = 0;
  while (i < ws.length) {
    let j = i;
    while (j + 1 < ws.length && j - i < 1000) j++;
    parts.push(`${i} [${ws.slice(i, j + 1).join(" ")}]`);
    i = j + 1;
  }
  return parts.join(" ");
}
