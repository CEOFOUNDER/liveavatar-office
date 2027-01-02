class ReqShim extends Request { toString() { return this.url; } }
(globalThis as any).Request = ReqShim;
(globalThis as any).caches = { default: { match: async () => undefined, put: async () => {}, delete: async () => false } };
(globalThis as any).KV = undefined;
import { buildReportPdf } from "../src/reportpdf";
import { interviewMeta } from "../src/report";
import fs from "fs";
const TOKEN = process.env.CLOUDFLARE_API_TOKEN!;
const ACC = "0dbb66f41d388618db54954774fd60bf";
const AI = { run: async (model: string, body: any) => {
  let r: any, j: any = null; for (let k = 0; k < 12; k++) { r = await fetch(process.env.OPENAI_API_BASE!.replace(/\/+$/, "") + "/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify((({ max_tokens, ...rest }) => ({ ...rest, model: process.env.MOCKMODEL || "gemini-3.8-flash", max_tokens: Math.max(32000, max_tokens) }))(body)) });
  j = await r.json().catch(()=>null); if (j?.code !== "llm_concurrency_limit" && j?.choices) break; await new Promise((x) => setTimeout(x, 1500 + k * 500)); } const t = String(j?.choices?.[0]?.message?.content ?? ""); if (!t) console.log("MOCKFAIL", r.status, JSON.stringify(j).slice(0,300), JSON.stringify(body).slice(0,200));
  if (body.response_format) { const s = t.indexOf("{"), e = t.lastIndexOf("}"); try { return { response: JSON.parse(t.slice(s, e + 1)) }; } catch { return { response: t }; } } // Workers AI json_object -> parsed object
  return { response: t };
} };
const DB: any = { prepare: () => ({ bind: () => ({ run: async () => ({}), first: async () => null }) }) };
const b = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const wizard = b.wizard || {};
const t0 = Date.now();
const out: any = await buildReportPdf({ AI, DB } as any, { wizard, transcript: b.exchange, info: b.info || "Société SaxeCap.", meta: { ...interviewMeta(b.meta, wizard, "h".repeat(32)), jdText: String(wizard.job_description || b.jd || "").slice(0, 4000) } } as any);
fs.writeFileSync("/tmp/hp.pdf", Buffer.from(out.bytes));
console.log(JSON.stringify({ ms: Date.now() - t0, pages: out.pages, checks: out.checks, bytes: out.bytes.length }));
