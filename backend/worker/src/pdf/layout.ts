/**
 * Deterministic layout engine for the detailed interview report, specification v4.0 (docs/rapport-detaille-v4.md).
 * The model only produces the plan (JSON, in the interview language); every visual decision is made here:
 * one family (Liberation Sans), three text styles only (Title 16 pt bold, Body 11 pt, Body bold 11 pt),
 * ink text only, rules in grey #6B7280, one box style (quotation, left rule, square corners), square bullets,
 * tables with header rules and no fill, page number footer, no header.
 */
import { A4, buildPdf, type Op, type PdfPage } from "./pdf";
import { parseTtf, subsetTtf, type Ttf } from "./ttf";
import { fmt1, type Lang } from "./strings";

export const C = { ink: "#111111", rule: "#6B7280", blue: "#1F4E79" };
/** The three text styles (spec v4.0 §3). No other size or weight is allowed. */
export const S = { title: 16, body: 11 };
const TITLE_LH = 1.2, LH = 1.5;
/** Glyphs that are not punctuation (spec v4.0 §6): arrows, bullets, dashes, separators. */
export const FORBIDDEN = /[→←↑↓↔⇒⇔•◦▪▫‣⁃➤▶►–—·|]/u;

const M = 56.7; // 20 mm
const TOP = M, BOTTOM = A4.h - M;
const W = A4.w - 2 * M;

/** Leading is fixed (spec v4.0 §4); the template never stretches text between lines. */
export function setLeading(_v: number) { /* kept for the test harness: v4.0 has one fixed leading */ }
export function leading() { return LH; }

/** Level of a score, for the label beside the score (no colour). */
export const levelOf = (v: number) => (v >= 3.5 ? 0 : v >= 2.5 ? 1 : 2);
/** Score as "3.3 / 5" with the language's decimal separator. */
export const fmtScore = (v: number, l: Lang) => `${fmt1(v, l)} / 5`;

function parseInline(s: string): { text: string; bold: boolean }[] {
  const out: { text: string; bold: boolean }[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(s))) { if (m.index > last) out.push({ text: s.slice(last, m.index), bold: false }); out.push({ text: m[1], bold: true }); last = m.index + m[0].length; }
  if (last < s.length) out.push({ text: s.slice(last), bold: false });
  return out;
}

export class Eng {
  pages: PdfPage[] = [];
  y = TOP;
  maxY: number[] = [TOP];
  reg: Ttf; bold: Ttf;
  tocs: { level: number; label: string; page: number }[] = [];
  pendingToc: { label: string; id: string }[] = [];
  firstPage = 1;
  dry = false;
  lastTableHeadPage = -1;
  annexPages: number[] = [];
  lang: Lang = "fr";
  pageStr: (n: number, t: number) => string = (n, t) => `Page ${n} sur ${t}`;
  constructor(reg: Uint8Array, boldF: Uint8Array) { this.reg = parseTtf(reg); this.bold = parseTtf(boldF); this.newPage(); }
  get page() { return this.pages.length - 1; }
  op(o: Op) { if (!this.dry) this.pages[this.page].ops.push(o); if (o.k === "r" || o.k === "t") { const b = o.k === "r" ? o.y + o.h : o.y + o.size; if (b > this.maxY[this.page]) this.maxY[this.page] = b; } }
  newPage() { this.pages.push({ ops: [] }); this.maxY.push(TOP); this.y = TOP; }
  get fill() { return (this.maxY[this.page] - TOP) / (BOTTOM - TOP); }
  width(s: string, size: number, bold = false) { const f = bold ? this.bold : this.reg; let w = 0; for (const ch of s) w += f.advance(f.cmap.get(ch.codePointAt(0)!) ?? f.cmap.get(0x3f) ?? 0); return (w * size) / f.upem; }
  wrap(s: string, size: number, width = W, bold = false): { text: string; bold: boolean }[][] {
    const lines: { text: string; bold: boolean }[][] = []; let cur: { text: string; bold: boolean }[] = []; let cw = 0;
    for (const run of parseInline(s)) {
      const words = run.text.split(/(\s+)/).filter((x) => x.length);
      for (const wd of words) {
        const w = this.width(wd, size, run.bold || bold);
        if (cw + w > width && cur.length && !/^\s+$/.test(wd)) { lines.push(cur); cur = []; cw = 0; if (/^\s+$/.test(wd)) continue; }
        const lastR = cur[cur.length - 1];
        if (lastR && lastR.bold === run.bold) lastR.text += wd; else cur.push({ text: wd, bold: run.bold });
        cw += w;
      }
    }
    if (cur.length) lines.push(cur);
    return lines;
  }
  /** Wrap with a hanging indent: first line width w1, following lines width w2, all lines start at x. */
  wrapHang(s: string, size: number, w1: number, w2: number): { text: string; bold: boolean }[][] {
    const words = s.split(/\s+/).filter(Boolean);
    const lines: { text: string; bold: boolean }[][] = []; let cur: { text: string; bold: boolean }[] = []; let cw = 0;
    for (const wd of words) {
      const w = this.width(wd + " ", size);
      if (cw + w > (lines.length ? w2 : w1) + 0.01 && cur.length) { lines.push(cur); cur = []; cw = 0; }
      const lastR = cur[cur.length - 1];
      if (lastR && !lastR.bold) lastR.text += " " + wd; else cur.push({ text: (cur.length ? " " : "") + wd, bold: false });
      cw += w;
    }
    if (cur.length) lines.push(cur);
    return lines;
  }
  line(il: { text: string; bold: boolean }[], x: number, y: number, size: number) {
    let cx = x;
    for (const r of il) { this.op({ k: "t", x: cx, y, size, bold: r.bold, color: (r as any).color || C.ink, text: r.text.replace(/^\s+$/, " ") }); cx += this.width(r.text, size, r.bold); }
  }
  /** Square frame around a score, width proportional to the score text (spec v4.0 §6.6). */
  scoreFrame(text: string, x: number, baseline: number, size: number, padX = 2.6) {
    const w = this.width(String(text).replace(/\*\*/g, ""), size, true) + padX * 2;
    const top = baseline - size * 0.95 - 0.6, h = size * 1.25 + 1.2;
    this.op({ k: "r", x, y: top, w, h, fill: "#FFFFFF", stroke: C.blue, lw: 0.8 });
  }
  /** Standalone score: blue bold text in a square frame, height fixed (1.5 lines), width follows the text. */
  scoreBadge(text: string, x: number, baseline: number, size: number) {
    const w = this.width(text, size, true) + 10, h = size * 1.55;
    const top = baseline - size * 0.95 - (h - size) / 2;
    this.op({ k: "r", x, y: top, w, h, fill: "#FFFFFF", stroke: C.blue, lw: 0.8 });
    this.op({ k: "t", x: x + 5, y: baseline, size, bold: true, color: C.blue, text });
    return w;
  }
  /** Paragraph (Body; bold = Body bold); returns height used. */
  para(s: string, o: { bold?: boolean; gap?: number; after?: number; x?: number; w?: number } = {}) {
    const size = S.body, lh = LH * size, x = o.x ?? M, w = o.w ?? W;
    const lines = this.wrap(s || "", size, w, !!o.bold);
    const gap = o.gap ?? 0, after = o.after ?? 0;
    if (gap) this.ensure(gap + lh);
    this.y += gap;
    for (const l of lines) {
      if (this.y + lh > BOTTOM + 0.01) this.newPage();
      this.y += lh * 0.78;
      this.line(l, x, this.y, size);
      this.y += lh * 0.22;
    }
    this.y += after;
    return lines.length * lh + gap + after;
  }
  ensure(h: number) { if (this.y + h > BOTTOM + 0.01) this.newPage(); }
  measure(fn: () => void) {
    const y = this.y, np = this.pages.length, nm = this.maxY.length, nt = this.tocs.length, dry = this.dry;
    const my = this.maxY.slice();
    this.dry = true; fn(); this.dry = dry;
    const h = this.y + (this.pages.length - np) * (BOTTOM - TOP) - y;
    this.pages.length = np; this.maxY.length = nm; for (let i = 0; i < nm; i++) this.maxY[i] = my[i]; this.tocs.length = nt; this.y = y;
    return h;
  }
  breakPage() { this.newPage(); }
  rule(gap = 6, lw = 0.8, x1 = M, x2 = M + W) { this.ensure(gap + 1); this.y += gap; this.op({ k: "l", x1, y1: this.y, x2, y2: this.y, color: C.rule, lw }); this.y += lw; }
  /** Section heading: Title, with a 0.8 pt rule below (spec v4.0 §5). */
  h1(num: string, title: string) {
    const label = num ? `${num}  ${title}` : title;
    this.pendingToc.push({ label, id: `${this.page}:${this.y}` });
    const h = 18 + S.title * TITLE_LH + 8 + 3 * S.body * LH;
    this.ensure(h);
    this.y += 14;
    this.op({ k: "t", x: M, y: this.y + S.title * 0.95, size: S.title, bold: true, color: C.blue, text: label });
    this.y += S.title * TITLE_LH;
    this.y += 4; this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.rule, lw: 0.8 }); this.y += 8;
    this.tocAt(label, this.page);
  }
  /** Sub-heading (question title): Title. */
  h2(title: string) {
    const lines = this.wrap(title, S.title, W, true).map((l) => l.map((r) => r.text).join(""));
    const h = 18 + lines.length * S.title * TITLE_LH + 6 + 3 * S.body * LH;
    this.ensure(h);
    this.y += 14;
    for (const l of lines) { this.y += S.title * TITLE_LH; this.op({ k: "t", x: M, y: this.y - S.title * 0.25, size: S.title, bold: true, color: C.ink, text: l }); }
    this.y += 6;
    this.tocAt(title, this.page);
  }
  tocAt(label: string, p: number) { this.tocs.push({ level: 0, label, page: p }); }
  /** Label: Body bold, normal case, always followed by a paragraph (spec v4.0 §4). */
  label(s: string, gap = 12) { this.ensure(gap + 4 * S.body * LH); this.y += gap; this.op({ k: "t", x: M, y: this.y + S.body * 0.95, size: S.body, bold: true, color: C.ink, text: s }); this.y += S.body * LH * 0.85; }
  bullets(items: string[], gap = 0) {
    if (gap) { this.ensure(gap + S.body * LH); this.y += gap; }
    for (const it of items) {
      const x = M + 13, w = W - 13;
      const lines = this.wrapHang(it, S.body, w, w - 13);
      if (this.y + lines.length * S.body * LH > BOTTOM + 0.01) this.newPage();
      this.y += S.body * LH * 0.78;
      this.op({ k: "r", x: M + 1, y: this.y - S.body * 0.27, w: 3.2, h: 3.2, fill: C.ink }); // square bullet, no radius
      lines.forEach((l, i) => { if (i) this.y += S.body * LH; this.line(l, i ? x + 13 : x, this.y, S.body); });
      this.y += S.body * LH * 0.22 + 2;
    }
  }
  numbered(items: string[], gap = 0) {
    if (gap) { this.ensure(gap + S.body * LH); this.y += gap; }
    items.forEach((it, n) => {
      const x = M + 17, w = W - 17;
      const lines = this.wrapHang(it, S.body, w, w - 17);
      if (this.y + lines.length * S.body * LH > BOTTOM + 0.01) this.newPage();
      this.y += S.body * LH * 0.78;
      this.op({ k: "t", x: M, y: this.y, size: S.body, bold: true, color: C.ink, text: `${n + 1}.` });
      lines.forEach((l, i) => { if (i) this.y += S.body * LH; this.line(l, i ? x + 17 : x, this.y, S.body); });
      this.y += S.body * LH * 0.22 + 2;
    });
  }
  /**
   * The only box of the template: a quotation (spec v4.0 §5): Body bold label, Body text, 2 pt left rule,
   * no fill, square corners. "info" and "action" are rendered as a label followed by a paragraph.
   */
  box(kind: "quote" | "info" | "action", label: string, text: string, gap = 8) {
    if (!text) return;
    if (kind !== "quote") { if (label) this.label(label, Math.max(12, gap)); this.para(text); return; }
    const pad = 9, size = S.body, lh = size * LH, inner = W - pad - 8;
    const lines = this.wrap(text, size, inner);
    const head = lh + 4;
    const H = BOTTOM - TOP;
    const hOf = (n: number) => head + n * lh + pad;
    if (this.y + gap + hOf(lines.length) > BOTTOM + 0.01 && hOf(lines.length) < H * 0.6) this.newPage();
    this.y += gap;
    let start = 0;
    do {
      const first = start === 0;
      const avail = BOTTOM - this.y;
      const maxN = Math.floor((avail - pad - (first ? head : 0)) / lh);
      let n = lines.length - start;
      if (n > maxN) { n = Math.min(maxN, n - 2); if (n < 1) n = maxN; }
      if (n < 1) { this.newPage(); continue; }
      const yy = this.y, seg = lines.slice(start, start + n);
      this.op({ k: "l", x1: M, y1: yy, x2: M, y2: yy + hOf(seg.length) - pad * 0.5, color: C.ink, lw: 2 });
      if (first) this.op({ k: "t", x: M + pad + 4, y: yy + size * 0.95, size, bold: true, color: C.ink, text: label });
      let cy = yy + head;
      seg.forEach((l, i) => { if (i) cy += lh; this.line(l, M + pad + 4, cy + size * 0.78, size); });
      this.y = yy + hOf(seg.length);
      start += n;
      if (start < lines.length) this.newPage();
    } while (start < lines.length);
  }
  /** Table: header row in Body bold, 0.8 pt rules above the header and below it, 0.3 pt rules between rows, no fill. */
  table(cols: number[], header: string[], rows: (string | { text: string; bold?: boolean; box?: boolean })[][], o: { gap?: number; firstColBold?: boolean } = {}) {
    const size = S.body, padX = 5, padY = 4.5, lh = size * 1.32;
    const cellText = (c: string | { text: string; bold?: boolean; box?: boolean }, i: number) => { const t = typeof c === "string" ? c : c.text; return o.firstColBold && i === 0 && !t.startsWith("**") ? `**${t}**` : t; };
    const rowH = (r: (string | { text: string; bold?: boolean })[]) => Math.max(...r.map((c, i) => this.wrap(cellText(c, i), size, cols[i] - padX * 2).length * lh)) + padY * 2;
    const hh = header.length ? rowH(header.map((h) => `**${h}**`)) : 0;
    const hs = rows.map(rowH);
    if (o.gap) { this.ensure(o.gap + hh + (hs[0] || 0)); this.y += o.gap; }
    const room = () => BOTTOM - this.y;
    if (hh + hs.slice(0, 2).reduce((a, b) => a + b, 0) > room() && hh + hs.reduce((a, b) => a + b, 0) <= BOTTOM - TOP) this.newPage();
    let onPage = 0;
    const drawHead = () => {
      if (!header.length) return;
      this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.rule, lw: 0.8 });
      let x = M;
      header.forEach((h, i) => { this.wrap(`**${h}**`, size, cols[i] - padX * 2).forEach((l, li) => this.line(l.map((q) => ({ ...q, bold: true })), x + padX, this.y + padY + size * 0.95 + li * lh, size)); x += cols[i]; });
      this.y += hh;
      this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.rule, lw: 0.8 });
    };
    const breaks = new Set<number>();
    {
      let avail = BOTTOM - this.y - hh, count = 0;
      for (let i = 0; i < rows.length; i++) {
        if (hs[i] > avail + 0.01 && i > 0) {
          let b = count === 1 ? i - 1 : i;
          if (rows.length - b === 1 && b > 0) b -= 1;
          breaks.add(b); avail = BOTTOM - TOP - hh - hs[b]; count = i - b; continue;
        }
        avail -= hs[i]; count++;
      }
    }
    if (hh) drawHead();
    rows.forEach((r, ri) => {
      const h = hs[ri];
      if (breaks.has(ri)) { this.newPage(); if (hh) drawHead(); onPage = 0; }
      if (this.y + h > BOTTOM + 0.01) { this.newPage(); if (hh) drawHead(); onPage = 0; }
      let x = M;
      r.forEach((c, i) => {
        const v = typeof c === "string" ? { text: c } : c;
        const lines = this.wrap(cellText(c, i), size, cols[i] - padX * 2);
        const blue = (l: { text: string; bold: boolean }[]) => (v.box ? l.map((q) => ({ ...q, color: C.blue })) : l);
        if (v.box) this.scoreFrame(v.text, x + padX, this.y + padY + size * 0.95, size);
        lines.forEach((l, li) => this.line(blue(li === 0 && v.bold ? l.map((q) => ({ ...q, bold: true })) : l), x + padX + (v.box ? 2.6 : 0), this.y + padY + size * 0.95 + li * lh, size));
        x += cols[i];
      });
      this.y += h; onPage++;
      this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.rule, lw: ri === rows.length - 1 ? 0.8 : 0.3 });
    });
  }
  /** Page number footer only (spec v4.0 §5); no header. */
  finish() {
    const n = this.pages.length;
    this.pages.forEach((p, i) => {
      const pn = i + 1;
      if (pn >= this.firstPage) {
        const t = this.pageStr(pn - this.firstPage + 1, n - this.firstPage + 1);
        p.ops.push({ k: "t", x: M + (W - this.width(t, S.body)) / 2, y: BOTTOM + 26, size: S.body, color: C.ink, text: t });
      }
    });
    while (this.pages.length > 1 && this.pages[this.pages.length - 1].ops.length === 0) { this.pages.pop(); this.maxY.pop(); }
  }
  fills() { return this.maxY.map((m) => (m - TOP) / (BOTTOM - TOP)); }
  /** Layout defects (spec v4.0 §7): overlaps, text outside the column, and the typographic controls. */
  defects() {
    const overlaps: string[] = [], overflow: string[] = [];
    const styles = new Set<string>(), colors = new Set<string>(), glyphs: string[] = [];
    let minSize = 99, radius = 0;
    const allowGuillemets = this.lang === "fr";
    this.pages.forEach((p, pi) => {
      const bx: { x: number; t: number; b: number; r: number; text: string }[] = [];
      for (const o of p.ops as any[]) {
        if (o.k === "r" && o.radius) radius++;
        if (o.k !== "t") continue;
        styles.add(`${o.size}${o.bold ? "b" : ""}`); colors.add(String(o.color).toUpperCase()); minSize = Math.min(minSize, o.size);
        const txt = String(o.text).replace(/\s+$/, "");
        const bad = txt.match(FORBIDDEN) || (!allowGuillemets && /[«»]/.test(txt));
        if (bad) glyphs.push(`p${pi + 1} «${bad[0]}»`);
        bx.push({ x: o.x, t: o.y - o.size * 0.96, b: o.y + o.size * 0.25, r: o.x + this.width(txt, o.size, !!o.bold), text: txt.slice(0, 24) });
      }
      for (const q of bx) if (q.r > M + W + 1.2 || q.x < M - 0.6) overflow.push(`p${pi + 1} «${q.text}»`);
      for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
        const a = bx[i], b = bx[j];
        if (Math.min(a.r, b.r) - Math.max(a.x, b.x) > 0.6 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.6) overlaps.push(`p${pi + 1} «${a.text}» / «${b.text}»`);
      }
    });
    return {
      overlaps, overflow, glyphs,
      styles: styles.size, stylesOk: styles.size <= 3, minSize, minSizeOk: minSize >= S.body - 0.01,
      inkOnly: [...colors].every((c) => c === C.ink || c === C.blue), radius: radius === 0,
    };
  }
}

export async function renderPdf(eng: Eng, fonts: { regular: Uint8Array; bold: Uint8Array }, meta: { title: string; author: string; subject?: string }) {
  return await buildPdf(fonts, eng.pages, meta);
}

export { A4, M, W, TOP, BOTTOM };
export { subsetTtf };
