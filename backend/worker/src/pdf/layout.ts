/**
 * Deterministic layout engine for the detailed interview report (spec v2.0, §5 typography, §6 pagination).
 * The LLM only produces the plan (JSON); every visual decision is made here: one family (Liberation Sans),
 * 6 sizes (21 title, 16 section, 12.5 question, 10.5 body, 9 small), 2 weights, 3 box styles, page rules.
 */
import { A4, buildPdf, type Op, type PdfPage } from "./pdf";
import { parseTtf, subsetTtf, type Ttf } from "./ttf";

export const C = { accent: "#1B2A4A", text: "#111111", sec: "#6B7280", rule: "#D1D5DB", boxGrey: "#F3F4F6", boxBlue: "#E8EDF6", actionBg: "#F3F7EF", actionBd: "#9DBF8F", actionTx: "#2E5D1F", tagFiche: "#1B2A4A", tagTyp: "#C77700", tagHyp: "#C62828", white: "#FFFFFF" };
const S = { h0: 21, h1: 16, h2: 12.5, body: 10.5, small: 9, big: 28 };
export const CRITERIA = ["Clarté et concision", "Preuves chiffrées", "Pertinence métier", "Rôle personnel et différenciation", "Alignement avec l'entreprise"];

const M = 56.7; // 20 mm
const TOP = M, BOTTOM = A4.h - M;
const W = A4.w - 2 * M;
/** Fixed body leading factor (spec v3 §2): the template never stretches the text between lines. */
let LH = 1.5;
export function setLeading(v: number) { LH = v; } // test harness only; production keeps 1.5
export function leading() { return LH; }

export const scoreColor = (v: number) => (v >= 3.5 ? "#2E7D32" : v >= 2.5 ? "#C77700" : "#C62828");
export const fr1 = (v: number) => v.toFixed(1).replace(".", ",");

type Inline = { text: string; bold: boolean; tag?: string };
function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  const re = /\[\[(fiche|typique|hypothèse)\]\]|\*\*([^*]+)\*\*/g;
  let last = 0; let m: RegExpExecArray | null;
  const push = (t: string, bold = false) => { if (t) out.push({ text: t, bold }); };
  while ((m = re.exec(s))) {
    push(s.slice(last, m.index));
    if (m[1]) out.push({ text: m[1], bold: false, tag: m[1] });
    else push(m[2], true);
    last = m.index + m[0].length;
  }
  push(s.slice(last));
  return out;
}

export class Eng {
  pages: PdfPage[] = [];
  y = TOP;
  maxY: number[] = [TOP];
  reg: Ttf; bold: Ttf;
  tocs: { level: number; label: string; page: number }[] = [];
  pendingToc: { label: string; id: string }[] = [];
  firstPage = 1; // 1-based page number shown to the reader
  dry = false;
  /** Section numbers (h1) that start on a new page; used as a last resort to reach the 20-page minimum. */
  sectionBreaks = new Set<string>();
  lastTableHeadPage = -1;
  annexPages: number[] = [];
  noHeader = new Set<number>();
  constructor(reg: Uint8Array, boldF: Uint8Array) { this.reg = parseTtf(reg); this.bold = parseTtf(boldF); this.newPage(); }
  get page() { return this.pages.length - 1; }
  op(o: Op) { if (!this.dry) this.pages[this.page].ops.push(o); if (o.k === "r" || o.k === "t") { const b = o.k === "r" ? o.y + o.h : o.y + o.size; if (b > this.maxY[this.page]) this.maxY[this.page] = b; } }
  newPage() { if (this.pages.length && !this.dry && (this.y <= TOP + 1 || this.pages[this.page].ops.length === 0)) { /* empty page: refuse */ this.y = TOP; return; } this.pages.push({ ops: [] }); this.maxY.push(TOP); this.y = TOP; }
  get fill() { return (this.maxY[this.page] - TOP) / (BOTTOM - TOP); }
  width(s: string, size: number, bold = false) { const f = bold ? this.bold : this.reg; let w = 0; for (const ch of s) w += f.advance(f.cmap.get(ch.codePointAt(0)!) ?? f.cmap.get(0x3f) ?? 0); return (w * size) / f.upem; }
  wrap(s: string, size: number, width = W, bold = false): Inline[][] {
    const lines: Inline[][] = []; let cur: Inline[] = []; let cw = 0;
    const tagW = (t: string) => this.width(t, S.small) + 10;
    for (const run of parseInline(s)) {
      if (run.tag) { const w = tagW(run.tag) + 3; if (cw + w > width && cur.length) { lines.push(cur); cur = []; cw = 0; } cur.push(run); cw += w; continue; }
      const words = run.text.split(/(\s+)/).filter((x) => x.length);
      for (const wd of words) {
        const w = this.width(wd, size, run.bold || bold);
        if (cw + w > width && cur.length && !/^\s+$/.test(wd)) { lines.push(cur); cur = []; cw = 0; if (/^\s+$/.test(wd)) continue; }
        const lastR = cur[cur.length - 1];
        if (lastR && lastR.bold === run.bold && !lastR.tag) lastR.text += wd; else cur.push({ text: wd, bold: run.bold });
        cw += w;
      }
    }
    if (cur.length) lines.push(cur);
    return lines;
  }
  line(il: Inline[], x: number, y: number, size: number, color = C.text) {
    let cx = x;
    for (const r of il) {
      if (r.tag) {
        const w = this.width(r.tag, S.small) + 10, col = r.tag === "fiche" ? C.tagFiche : r.tag === "typique" ? C.tagTyp : C.tagHyp;
        this.op({ k: "r", x: cx, y: y - size + 1.5, w, h: S.small + 3.5, fill: r.tag === "fiche" ? "#E6EAF2" : r.tag === "typique" ? "#FDF3E6" : "#FBE9E9", stroke: col, lw: 0.5, radius: 2 });
        this.op({ k: "t", x: cx + 5, y: y - size + 2 + S.small * 0.86, size: S.small, color: col, text: r.tag });
        cx += w + 3; continue;
      }
      const t = r.text.replace(/^\s+$/, " ");
      this.op({ k: "t", x: cx, y, size, bold: r.bold, color, text: t });
      cx += this.width(r.text, size, r.bold);
    }
  }
  /** Paragraph; returns height used. gap = space before. */
  para(s: string, o: { size?: number; bold?: boolean; color?: string; gap?: number; after?: number; x?: number; w?: number; lh?: number } = {}) {
    const size = o.size ?? S.body, lh = (o.lh ?? LH) * size, x = o.x ?? M, w = o.w ?? W;
    const lines = this.wrap(s, size, w, !!o.bold);
    const gap = o.gap ?? 0, after = o.after ?? 0;
    if (gap) this.ensure(gap + lh);
    this.y += gap;
    for (const l of lines) {
      if (this.y + lh > BOTTOM + 0.01) { this.newPage(); }
      this.y += lh * 0.78;
      const il = o.bold ? l.map((r) => ({ ...r, bold: true })) : l;
      this.line(il, x, this.y, size, o.color ?? C.text);
      this.y += lh * 0.22;
    }
    this.y += after;
    return lines.length * lh + gap + after;
  }
  /** Ensure h pt available on current page (break otherwise). */
  ensure(h: number) { if (this.y + h > BOTTOM + 0.01) this.newPage(); }
  /** Measure-only run of fn (same layout state, dry). */
  measure(fn: () => void) {
    const y = this.y, np = this.pages.length, nm = this.maxY.length, nt = this.tocs.length, dry = this.dry, th = this.lastTableHeadPage;
    const my = this.maxY.slice();
    this.dry = true; fn(); this.dry = dry;
    const h = this.y + (this.pages.length - np) * (BOTTOM - TOP) - y;
    this.pages.length = np; this.maxY.length = nm; for (let i = 0; i < nm; i++) this.maxY[i] = my[i]; this.tocs.length = nt; this.y = y; this.lastTableHeadPage = th;
    return h;
  }
  breakPage() { this.newPage(); }
  rule(gap = 6) { this.ensure(gap + 1); this.y += gap; this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.rule, lw: 0.6 }); this.y += 1; }
  h1(num: string, title: string) {
    if (num && this.sectionBreaks.has(num) && this.y > TOP + 1) this.newPage();
    const label = num ? `${num}  ${title}` : title;
    this.pendingToc.push({ label: num ? label : title, id: `${this.page}:${this.y}` });
    // keep with at least 3 body lines
    const h = 10 + S.h1 * 1.25 + 6 + 3 * S.body * LH;
    this.ensure(h);
    this.y += 4;
    this.op({ k: "t", x: M, y: this.y + S.h1 * 0.95, size: S.h1, bold: true, color: C.accent, text: label });
    this.y += S.h1 * 1.25 + 2;
    this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.accent, lw: 1 });
    this.y += 6;
    this.tocAt(label, this.page);
  }
  h2(title: string) {
    const lines = this.wrap(title, S.h2, W, true).map((l) => l.map((r) => r.text).join(""));
    const h = 8 + lines.length * S.h2 * 1.35 + 3 + 3 * S.body * LH;
    this.ensure(h);
    this.y += 6;
    for (const l of lines) { this.y += S.h2 * 1.2; this.op({ k: "t", x: M, y: this.y, size: S.h2, bold: true, color: C.accent, text: l }); }
    this.y += S.h2 * 0.15 + 3;
    this.tocAt(title, this.page);
  }
  tocAt(label: string, p: number) { this.tocs.push({ level: 0, label, page: p }); }
  label(s: string, gap = 8) { this.ensure(gap + 3 * S.body * LH); this.y += gap; this.op({ k: "t", x: M, y: this.y + S.small * 0.95, size: S.small, bold: true, color: C.accent, text: s.toUpperCase() }); this.y += S.small * 1.5; }
  bullets(items: string[], gap = 0) {
    if (gap) { this.ensure(gap + S.body * LH); this.y += gap; }
    for (const it of items) {
      const x = M + 12, w = W - 12;
      const lines = this.wrap(it, S.body, w);
      if (this.y + lines.length * S.body * LH > BOTTOM + 0.01) this.newPage();
      this.y += S.body * LH * 0.78;
      this.op({ k: "r", x: M + 2, y: this.y - 2.2, w: 3, h: 3, fill: C.accent, radius: 1.5 });
      lines.forEach((l, i) => { if (i) this.y += S.body * LH; this.line(l, x, this.y, S.body); });
      this.y += S.body * LH * 0.22 + 1.5;
    }
  }
  numbered(items: string[], gap = 0) {
    if (gap) { this.ensure(gap + S.body * LH); this.y += gap; }
    items.forEach((it, n) => {
      const x = M + 16, w = W - 16;
      const lines = this.wrap(it, S.body, w);
      if (this.y + lines.length * S.body * LH > BOTTOM + 0.01) this.newPage();
      this.y += S.body * LH * 0.78;
      this.op({ k: "t", x: M, y: this.y, size: S.body, bold: true, color: C.accent, text: `${n + 1}.` });
      lines.forEach((l, i) => { if (i) this.y += S.body * LH; this.line(l, x, this.y, S.body); });
      this.y += S.body * LH * 0.22 + 1.5;
    });
  }
  /** One of the 3 box styles: quote (label + text), info, action. */
  box(kind: "quote" | "info" | "action", label: string, text: string, gap = 8) {
    const pad = 10, size = S.body, H = BOTTOM - TOP;
    const inner = W - pad * 2 - (kind === "quote" ? 3 : 0);
    const lines = this.wrap(text || "", size, inner);
    if (!lines.length) return; // nothing to say: no empty box (spec v2.0 §6)
    const head = S.small * 1.45 + 3, lh = size * LH;
    const hOf = (n: number, withHead: boolean) => pad * 2 + (withHead ? head : 0) + n * lh;
    const h = hOf(lines.length, true);
    // Short box that does not fit: next page. Tall box: split so the page is not left half empty (spec v2.0 §6).
    if (this.y + gap + h > BOTTOM + 0.01 && h < H * 0.6) this.newPage();
    this.y += gap;
    const drawBox = (yy: number, hAt: number) => {
      if (kind === "quote") {
        this.op({ k: "r", x: M, y: yy, w: W, h: hAt, fill: C.boxBlue });
        this.op({ k: "r", x: M, y: yy, w: 3, h: hAt, fill: C.accent });
      } else if (kind === "info") this.op({ k: "r", x: M, y: yy, w: W, h: hAt, fill: C.boxGrey, stroke: C.rule, lw: 0.5, radius: 4 });
      else this.op({ k: "r", x: M, y: yy, w: W, h: hAt, fill: C.actionBg, stroke: C.actionBd, lw: 0.6, radius: 4 });
    };
    const lx = M + pad + (kind === "quote" ? 3 : 0);
    let start = 0;
    do {
      const first = start === 0;
      const avail = BOTTOM - this.y;
      const maxN = Math.floor((avail - pad * 2 - (first ? head : 0)) / lh);
      let n = lines.length - start;
      if (n > maxN) { n = Math.min(maxN, n - 2); if (n < 1) n = maxN; } // no 1-2 line widow in the continuation
      if (n < 1) { this.newPage(); continue; }
      const yy = this.y, seg = lines.slice(start, start + n);
      drawBox(yy, hOf(seg.length, first));
      let cy = yy + pad + S.small * 0.95;
      if (first) { this.op({ k: "t", x: lx, y: cy, size: S.small, bold: true, color: kind === "action" ? C.actionTx : kind === "quote" ? C.accent : C.sec, text: label }); cy += head - S.small * 0.22; }
      else cy = yy + pad;
      seg.forEach((l, i) => { if (i) cy += lh; this.line(l, lx, cy + size * 0.78, size); });
      this.y = yy + hOf(seg.length, first) + gap * 0.6;
      start += n;
      if (start < lines.length) this.newPage();
    } while (start < lines.length);
  }
  /** Table with header row, repeated on page breaks; cols in pt. Cells may contain **bold** and [[tag]]. */
  table(cols: number[], header: string[], rows: (string | { text: string; color?: string; bold?: boolean })[][], o: { size?: number; gap?: number; firstColBold?: boolean } = {}) {
    const size = o.size ?? S.small, padX = 5, padY = 4.5;
    // Measure exactly what is drawn: the first column may be drawn in bold (wider), never measure the plain text.
    const cellText = (c: (string | { text: string; color?: string; bold?: boolean }), i: number) => { const t = typeof c === "string" ? c : c.text; return o.firstColBold && i === 0 && !t.startsWith("**") ? `**${t}**` : t; };
    const rowH = (r: (string | { text: string; color?: string; bold?: boolean })[]) => Math.max(...r.map((c, i) => this.wrap(cellText(c, i), size, cols[i] - padX * 2).length * size * 1.32)) + padY * 2;
    const hh = header.length ? rowH(header.map((h) => `**${h}**`)) : 0;
    const hs = rows.map(rowH);
    if (o.gap) { this.ensure(o.gap + hh + (hs[0] || 0)); this.y += o.gap; }
    // §6.5: header never alone; at least 3 rows below a header, at least 2 rows before a break
    const room = () => BOTTOM - this.y;
    if (hh + hs.slice(0, 2).reduce((a, b) => a + b, 0) > room() && hh + hs.reduce((a, b) => a + b, 0) <= BOTTOM - TOP) this.newPage();
    let onPage = 0;
    const drawHead = () => {
      if (!header.length) return;
      this.op({ k: "r", x: M, y: this.y, w: W, h: hh, fill: C.accent });
      let x = M;
      header.forEach((h, i) => { this.op({ k: "t", x: x + padX, y: this.y + padY + size * 0.95, size, bold: true, color: C.white, text: h }); x += cols[i]; });
      this.y += hh;
    };
    // Pre-plan the breaks: never leave a single row at the bottom of a page (spec v2.0 §6, at least 2 rows before a break).
    const breaks = new Set<number>();
    {
      let avail = BOTTOM - this.y - hh, count = 0;
      for (let i = 0; i < rows.length; i++) {
        if (hs[i] > avail + 0.01 && i > 0) {
          let b = count === 1 ? i - 1 : i;
          if (rows.length - b === 1 && b > 0) b -= 1; // never a single row after the break either
          breaks.add(b); avail = BOTTOM - TOP - hh - hs[b]; count = i - b; continue;
        }
        avail -= hs[i]; count++;
      }
    }
    if (hh) drawHead();
    rows.forEach((r, ri) => {
      const h = hs[ri];
      if (breaks.has(ri)) { this.newPage(); if (hh) drawHead(); onPage = 0; }
      if (this.y + h > BOTTOM + 0.01) {
        // leave at least 2 rows on the previous page when possible: move the last 2 rows over
        if (onPage >= 2 && onPage < 3 && ri >= 3) { /* keep as is: 2 rows stay */ }
        this.newPage(); if (hh) drawHead(); onPage = 0;
        if (ri + 2 < rows.length && hs.slice(ri, ri + 2).reduce((a, b) => a + b, 0) > room()) { /* extremely tall rows */ }
      }
      if (ri % 2 === 1) this.op({ k: "r", x: M, y: this.y, w: W, h, fill: "#F8F9FB" });
      let x = M;
      r.forEach((c, i) => {
        const v = typeof c === "string" ? { text: c } : c;
        const lines = this.wrap(cellText(c, i), size, cols[i] - padX * 2);
        lines.forEach((l, li) => this.line(li === 0 && v.bold ? l.map((q) => ({ ...q, bold: true })) : l, x + padX, this.y + padY + size * 0.95 + li * size * 1.32, size, v.color ?? C.text));
        x += cols[i];
      });
      this.y += h; onPage++;
      this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.rule, lw: 0.4 });
    });
  }
  /** Finishes: header (pages ≥ 2), footer with page numbers. */
  finish() {
    const n = this.pages.length;
    this.pages.forEach((p, i) => {
      const pn = i + 1;
      if (pn > this.firstPage) {
        p.ops.push({ k: "t", x: M, y: TOP - 24, size: S.small, color: C.sec, text: this.headerLeft });
        const r = this.headerRight;
        p.ops.push({ k: "t", x: M + W - this.width(r, S.small), y: TOP - 24, size: S.small, color: C.sec, text: r });
        p.ops.push({ k: "l", x1: M, y1: TOP - 16, x2: M + W, y2: TOP - 16, color: C.rule, lw: 0.5 });
      }
      if (pn >= this.firstPage) {
        const t = `Page ${pn - this.firstPage + 1} sur ${n - this.firstPage + 1}`;
        p.ops.push({ k: "t", x: M + (W - this.width(t, S.small)) / 2, y: BOTTOM + 26, size: S.small, color: C.sec, text: t });
      }
    });
    void this.noHeader;
    while (this.pages.length > 1 && this.pages[this.pages.length - 1].ops.length === 0) { this.pages.pop(); this.maxY.pop(); }
  }
  headerLeft = ""; headerRight = "";
  fills() { return this.maxY.map((m) => (m - TOP) / (BOTTOM - TOP)); }
  /** Layout defects (spec v3 §6): overlapping text, text outside the text column. */
  defects() {
    const overlaps: string[] = [], overflow: string[] = [];
    this.pages.forEach((p, pi) => {
      const bx = p.ops.filter((o) => o.k === "t").map((o: any) => ({ x: o.x, t: o.y - o.size * 0.96, b: o.y + o.size * 0.25, r: o.x + this.width(String(o.text).replace(/\s+$/, ""), o.size, !!o.bold), text: String(o.text).slice(0, 24) }));
      for (const q of bx) if (q.r > M + W + 0.6 || q.x < M - 0.6) overflow.push(`p${pi + 1} «${q.text}»`);
      for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
        const a = bx[i], b = bx[j];
        if (Math.min(a.r, b.r) - Math.max(a.x, b.x) > 0.6 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.6) overlaps.push(`p${pi + 1} «${a.text}» / «${b.text}»`);
      }
    });
    return { overlaps, overflow };
  }
}

export async function renderPdf(eng: Eng, fonts: { regular: Uint8Array; bold: Uint8Array }, meta: { title: string; author: string; subject?: string }) {
  const r = await buildPdf(fonts, eng.pages, meta);
  return r;
}

export { A4, M, W, TOP, BOTTOM, S };
