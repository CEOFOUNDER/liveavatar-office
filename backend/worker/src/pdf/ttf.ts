/**
 * Minimal TrueType parser + subsetter, used to embed Liberation Sans (SIL OFL) in the report PDF.
 * Only what the PDF writer needs: cmap (4/12), metrics, glyph outlines (with composite remapping).
 * No hinting tables are kept (cvt/fpgm/prep dropped); glyf, loca, hmtx, head, hhea, maxp, OS/2, post, name, cmap are rebuilt.
 */
export interface Ttf {
  data: Uint8Array;
  tables: Record<string, { off: number; len: number }>;
  upem: number;
  ascent: number; // hhea ascender (font units)
  descent: number; // hhea descender (negative)
  lineGap: number;
  bbox: [number, number, number, number];
  capHeight: number;
  numberOfHMetrics: number;
  numGlyphs: number;
  longLoca: boolean;
  cmap: Map<number, number>;
  advance(gid: number): number;
  loca(g: number): number;
}

const dv = (d: Uint8Array) => new DataView(d.buffer, d.byteOffset, d.byteLength);

export function parseTtf(data: Uint8Array): Ttf {
  const v = dv(data);
  const n = v.getUint16(4);
  const tables: Record<string, { off: number; len: number }> = {};
  for (let i = 0; i < n; i++) {
    const p = 12 + i * 16;
    let tag = "";
    for (let k = 0; k < 4; k++) tag += String.fromCharCode(v.getUint8(p + k));
    tables[tag] = { off: v.getUint32(p + 8), len: v.getUint32(p + 12) };
  }
  const need = ["head", "hhea", "maxp", "hmtx", "cmap", "glyf", "loca"];
  for (const t of need) if (!tables[t]) throw new Error("font: table " + t + " missing");
  const head = tables.head.off, hhea = tables.hhea.off, maxp = tables.maxp.off;
  const upem = v.getUint16(head + 18);
  const bbox: [number, number, number, number] = [v.getInt16(head + 36), v.getInt16(head + 38), v.getInt16(head + 40), v.getInt16(head + 42)];
  const longLoca = v.getInt16(head + 50) === 1;
  const ascent = v.getInt16(hhea + 4), descent = v.getInt16(hhea + 6), lineGap = v.getInt16(hhea + 8);
  const numberOfHMetrics = v.getUint16(hhea + 34);
  const numGlyphs = v.getUint16(maxp + 4);
  let capHeight = 0;
  if (tables["OS/2"]) {
    const os2 = tables["OS/2"].off;
    const ver = v.getUint16(os2);
    if (ver >= 2) capHeight = v.getInt16(os2 + 88);
  }
  if (!capHeight) capHeight = Math.round(ascent * 0.7);
  const loca = (g: number) => (longLoca ? v.getUint32(tables.loca.off + g * 4) : v.getUint16(tables.loca.off + g * 2) * 2);
  // cmap: prefer format 12 (3,10), else format 4 (3,1) / (0,x)
  const cm = tables.cmap.off, nt = v.getUint16(cm + 2);
  let best = 0, bestScore = -1;
  for (let i = 0; i < nt; i++) {
    const p = cm + 4 + i * 8, pid = v.getUint16(p), eid = v.getUint16(p + 2), off = cm + v.getUint32(p + 4);
    const fmt = v.getUint16(off);
    const score = (fmt === 12 ? 10 : fmt === 4 ? 5 : 0) + (pid === 3 ? 1 : 0);
    if (score > bestScore) { bestScore = score; best = off; }
  }
  const cmap = new Map<number, number>();
  const fmt = v.getUint16(best);
  if (fmt === 4) {
    const segX2 = v.getUint16(best + 6), seg = segX2 / 2;
    const endO = best + 14, startO = endO + segX2 + 2, deltaO = startO + segX2, rangeO = deltaO + segX2;
    for (let s = 0; s < seg; s++) {
      const end = v.getUint16(endO + s * 2), start = v.getUint16(startO + s * 2), delta = v.getInt16(deltaO + s * 2), ro = v.getUint16(rangeO + s * 2);
      if (start === 0xffff) continue;
      for (let c = start; c <= end && c < 0xffff; c++) {
        let g: number;
        if (ro === 0) g = (c + delta) & 0xffff;
        else {
          const gi = rangeO + s * 2 + ro + (c - start) * 2;
          if (gi + 1 >= data.length) continue;
          g = v.getUint16(gi);
          if (g) g = (g + delta) & 0xffff;
        }
        if (g && !cmap.has(c)) cmap.set(c, g);
      }
    }
  } else if (fmt === 12) {
    const ng = v.getUint32(best + 12);
    for (let i = 0; i < ng; i++) {
      const p = best + 16 + i * 12, sc = v.getUint32(p), ec = v.getUint32(p + 4), sg = v.getUint32(p + 8);
      for (let c = sc; c <= ec && c < 0x30000; c++) if (!cmap.has(c)) cmap.set(c, sg + (c - sc));
    }
  }
  const hm = tables.hmtx.off;
  const advance = (g: number) => (g < numberOfHMetrics ? v.getUint16(hm + g * 4) : v.getUint16(hm + (numberOfHMetrics - 1) * 4));
  return { data, tables, upem, ascent, descent, lineGap, bbox, capHeight, numberOfHMetrics, numGlyphs, longLoca, cmap, advance, loca };
}

/** Glyph id for a Unicode code point; falls back to '?' then glyph 0. */
export function gidOf(f: Ttf, cp: number): number {
  return f.cmap.get(cp) ?? f.cmap.get(0x3f) ?? 0;
}

const pad4 = (n: number) => (n + 3) & ~3;

function checksum(b: Uint8Array, start = 0, end = b.length) {
  let sum = 0;
  for (let i = start; i < end; i += 4) {
    const w = ((b[i] || 0) << 24) | ((b[i + 1] || 0) << 16) | ((b[i + 2] || 0) << 8) | (b[i + 3] || 0);
    sum = (sum + (w >>> 0)) >>> 0;
  }
  return sum >>> 0;
}

function compositeComponents(f: Ttf, g: number): number[] {
  const v = dv(f.data);
  const g0 = f.loca(g), g1 = f.loca(g + 1);
  if (g1 <= g0) return [];
  let p = f.tables.glyf.off + g0 + 10;
  const nContours = v.getInt16(f.tables.glyf.off + g0);
  if (nContours >= 0) return [];
  const out: number[] = [];
  for (;;) {
    const flags = v.getUint16(p); const gIdx = v.getUint16(p + 2);
    out.push(gIdx);
    p += 4 + (flags & 0x0001 ? 4 : 2) + (flags & 0x0008 ? 2 : flags & 0x0040 ? 4 : flags & 0x0080 ? 8 : 0);
    if (!(flags & 0x0020)) break;
  }
  return out;
}

function remapComposite(f: Ttf, g: number, map: Map<number, number>): Uint8Array {
  const v = dv(f.data);
  const g0 = f.loca(g), g1 = f.loca(g + 1);
  const src = f.data.subarray(f.tables.glyf.off + g0, f.tables.glyf.off + g1);
  const out = new Uint8Array(src.length);
  out.set(src);
  const o = dv(out);
  let p = 10;
  for (;;) {
    const flags = o.getUint16(p);
    const gIdx = o.getUint16(p + 2);
    const m = map.get(gIdx);
    if (m !== undefined) o.setUint16(p + 2, m);
    p += 4 + (flags & 0x0001 ? 4 : 2) + (flags & 0x0008 ? 2 : flags & 0x0040 ? 4 : flags & 0x0080 ? 8 : 0);
    if (!(flags & 0x0020)) break;
  }
  void v;
  return out;
}

export interface Subset {
  font: Uint8Array;
  /** New glyph id in the subset for a Unicode code point (0 = .notdef). */
  gid(cp: number): number;
  /** Advance width in font units for the subset glyph of a code point. */
  width(cp: number): number;
  /** All code points kept, in glyph order. */
  chars: number[];
  /** Advance (font units) for each subset glyph id, in id order. */
  gwidths: number[];
  upem: number; ascent: number; descent: number; lineGap: number; capHeight: number; bbox: number[];
}

/**
 * Builds a subset TrueType font containing .notdef and the glyphs (and composite components) of `text`'s code points.
 * The subset is deterministic for a given font and code-point set.
 */
export function subsetTtf(f: Ttf, text: string): Subset {
  const chars: number[] = [];
  const seen = new Set<number>();
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (!seen.has(cp)) { seen.add(cp); chars.push(cp); }
  }
  const gids: number[] = [0];
  const cpOf = new Map<number, number>();
  const oldToNew = new Map<number, number>([[0, 0]]);
  for (const cp of chars) {
    const g = gidOf(f, cp);
    if (oldToNew.has(g)) { cpOf.set(cp, oldToNew.get(g)!); continue; }
    oldToNew.set(g, gids.length); gids.push(g); cpOf.set(cp, oldToNew.get(g)!);
    for (const c of compositeComponents(f, g)) {
      if (!oldToNew.has(c)) { oldToNew.set(c, gids.length); gids.push(c); }
    }
  }
  const n = gids.length;
  const glyfOff = f.tables.glyf.off;
  const glyphData: Uint8Array[] = gids.map((g) => {
    const a = f.loca(g), b = f.loca(g + 1);
    if (b <= a) return new Uint8Array(0);
    const g0 = f.loca(g);
    const nContours = dv(f.data).getInt16(glyfOff + g0);
    return nContours < 0 ? remapComposite(f, g, oldToNew) : f.data.subarray(glyfOff + a, glyfOff + b);
  });
  // glyf + short loca
  let total = 0;
  for (const g of glyphData) total += pad4(g.length);
  const glyf = new Uint8Array(total);
  const loca = new Uint8Array((n + 1) * 2);
  {
    const lv = new DataView(loca.buffer);
    let p = 0;
    for (let i = 0; i < n; i++) { lv.setUint16(i * 2, p / 2); glyf.set(glyphData[i], p); p += pad4(glyphData[i].length); }
    lv.setUint16(n * 2, p / 2);
  }
  const hmtx = new Uint8Array(n * 4);
  { const hv = new DataView(hmtx.buffer); gids.forEach((g, i) => { hv.setUint16(i * 4, f.advance(g)); hv.setUint16(i * 4 + 2, 0); }); }
  const maxp = new Uint8Array(f.tables.maxp.len);
  maxp.set(f.data.subarray(f.tables.maxp.off, f.tables.maxp.off + f.tables.maxp.len));
  new DataView(maxp.buffer).setUint16(4, n);
  const hhea = new Uint8Array(f.tables.hhea.len);
  hhea.set(f.data.subarray(f.tables.hhea.off, f.tables.hhea.off + f.tables.hhea.len));
  new DataView(hhea.buffer).setUint16(34, n);
  const head = new Uint8Array(54);
  head.set(f.data.subarray(f.tables.head.off, f.tables.head.off + 54));
  new DataView(head.buffer).setInt16(50, 0); // short loca
  new DataView(head.buffer).setUint32(8, 0); // checksum adjustment, fixed below
  const os2 = f.tables["OS/2"] ? f.data.slice(f.tables["OS/2"].off, f.tables["OS/2"].off + f.tables["OS/2"].len) : new Uint8Array(0);
  const post = new Uint8Array(32); { const pv = new DataView(post.buffer); pv.setUint32(0, 0x00030000); pv.setInt32(4, 0); pv.setInt16(8, -100); pv.setInt16(10, 50); }
  const name = new Uint8Array([0, 0, 0, 0, 0, 6]);
  // cmap format 4
  const cmapEntries = [...cpOf.entries()].filter(([cp]) => cp < 0xffff).sort((a, b) => a[0] - b[0]);
  const segs: [number, number, number][] = [];
  for (const [cp, g] of cmapEntries) {
    const last = segs[segs.length - 1];
    if (last && cp === last[1] + 1 && ((g - cp) & 0xffff) === last[2]) last[1] = cp;
    else segs.push([cp, cp, (g - cp) & 0xffff]);
  }
  segs.push([0xffff, 0xffff, 1]);
  const segX2 = segs.length * 2;
  const cmapLen = 28 + segX2 * 4;
  const cmap = new Uint8Array(cmapLen);
  { const cv = new DataView(cmap.buffer);
    cv.setUint16(0, 0); cv.setUint16(2, 1); cv.setUint16(4, 3); cv.setUint16(6, 1); cv.setUint32(8, 12);
    cv.setUint16(12, 4); cv.setUint16(14, cmapLen - 12); cv.setUint16(16, 0); cv.setUint16(18, segX2);
    cv.setUint16(20, 0); cv.setUint16(22, 0); cv.setUint16(24, 0);
    const endO = 26, startO = 28 + segX2, deltaO = 28 + 2 * segX2, rangeO = 28 + 3 * segX2;
    segs.forEach(([a, b, d], i) => { cv.setUint16(endO + i * 2, b); cv.setUint16(startO + i * 2, a); cv.setUint16(deltaO + i * 2, d); cv.setUint16(rangeO + i * 2, 0); });
  }
  const tabs: [string, Uint8Array][] = [["OS/2", os2], ["cmap", cmap], ["glyf", glyf], ["head", head], ["hhea", hhea], ["hmtx", hmtx], ["loca", loca], ["maxp", maxp], ["name", name], ["post", post]].filter(([, b]) => b.length) as [string, Uint8Array][];
  tabs.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const numTables = tabs.length;
  const es = Math.floor(Math.log2(numTables));
  const sr = (1 << es) * 16;
  let size = 12 + numTables * 16;
  for (const [, b] of tabs) size += pad4(b.length);
  const out = new Uint8Array(size);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, 0x00010000); ov.setUint16(4, numTables); ov.setUint16(6, sr * 16); ov.setUint16(8, es); ov.setUint16(10, numTables * 16 - sr);
  let off = 12 + numTables * 16;
  let headOff = 0;
  tabs.forEach(([tag, b], i) => {
    const p = 12 + i * 16;
    for (let k = 0; k < 4; k++) out[p + k] = tag.charCodeAt(k);
    if (tag === "head") headOff = off;
    ov.setUint32(p + 4, checksum(b)); ov.setUint32(p + 8, off); ov.setUint32(p + 12, b.length);
    out.set(b, off); off += pad4(b.length);
  });
  const adj = (0xb1b0afba - checksum(out)) >>> 0;
  ov.setUint32(headOff + 8, adj);
  return {
    font: out, gid: (cp: number) => cpOf.get(cp) ?? cpOf.get(0x3f) ?? 0,
    width: (cp: number) => f.advance(gidOf(f, cp)), gwidths: gids.map((g) => f.advance(g)), chars, upem: f.upem, ascent: f.ascent, descent: f.descent, lineGap: f.lineGap, capHeight: f.capHeight, bbox: f.bbox,
  };
}
