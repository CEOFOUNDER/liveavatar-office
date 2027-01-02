"""Live video-quality monitor for the interview page.
Usage: python3 perf_mon.py <cfg.json>   (same cfg as e2e2.py)
Records every 500 ms: source video currentTime / readyState / frames, rAF rate, long tasks,
and WebRTC inbound stats of the avatar video and audio receivers. Writes perf.json in cfg.out.
"""
import asyncio, json, sys, time, re
from playwright.async_api import async_playwright

CFG = json.load(open(sys.argv[1]))
OUT = CFG["out"]
LOG = open(f"{OUT}/perf_console.log", "w")
T0 = time.time()
W = CFG.get("wizard", {})

def log(*a):
    line = f"[{time.time() - T0:6.1f}s] " + " ".join(str(x) for x in a)
    print(line, flush=True); LOG.write(line + "\n"); LOG.flush()

INIT = r"""
(() => {
  const m = { raf: 0, longtasks: [], samples: [], ev: [] };
  window.__mon = m;
  const loop = () => { m.raf++; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  try { new PerformanceObserver(l => l.getEntries().forEach(e => m.longtasks.push([Math.round(performance.now()), Math.round(e.duration)]))).observe({ type: "longtask", buffered: false }); } catch {}
  m.rvfc = 0;
  try { const o = HTMLVideoElement.prototype.requestVideoFrameCallback; HTMLVideoElement.prototype.requestVideoFrameCallback = function (cb) { return o.call(this, (now, md) => { if (this.id === "source") m.rvfc++; cb(now, md); }); }; } catch {}
  const push = (t, d) => m.ev.push([Math.round(performance.now() - m.t0), t, d]);
  const kick = () => { if (!m.poll) { m.poll = setInterval(poll, 500); } };
  async function poll() {
    const v = document.getElementById("source");
    const q = v && v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
    const s = { ms: Math.round(performance.now()), raf: m.raf,
      ct: v ? +v.currentTime.toFixed(3) : -1, w: v ? v.videoWidth : 0, h: v ? v.videoHeight : 0,
      rs: v ? v.readyState : 0, p: v ? v.paused : null,
      vf: q ? q.totalVideoFrames : null, vd: q ? q.droppedVideoFrames : null,
      rvfc: m.rvfc, cv: (() => { const c = document.querySelector("canvas#view") || document.querySelector("canvas"); return c ? c.width + "x" + c.height : ""; })(),
      dpr: window.devicePixelRatio };
    const r = window.__fr && window.__fr.room;
    if (r) {
      s.rs_state = r.state; s.rq = (r.connectionQuality || "").toString();
      try {
        for (const p of r.remoteParticipants.values()) {
          for (const pub of p.trackPublications.values()) {
            const tr = pub.track; if (!tr || !tr.receiver) continue;
            const st = await tr.receiver.getStats(); const k = pub.kind === "video" ? "v" : "a";
            st.forEach(x => {
              if (x.type !== "inbound-rtp" || x.kind !== (k === "v" ? "video" : "audio")) return;
              s[k] = { br: x.bytesReceived, fr: x.framesDecoded, fd: x.framesDropped, fl: x.freezeCount, ftd: x.totalFreezesDuration,
                      jit: x.jitter, pl: x.packetsLost, pk: x.packetsReceived, nf: x.nackCount, fi: x.framesReceived,
                      bei: x.jitterBufferEmittedCount, bed: x.jitterBufferDelay, key: x.keyFramesDecoded, pli: x.pliCount };
            });
          }
        }
      } catch (e) { s.terr = String(e).slice(0, 120); }
    }
    m.samples.push(s);
  }
  const iv = setInterval(() => { if (window.__fr && window.__fr.room) { m.t0 = m.t0 || performance.now(); kick(); clearInterval(iv); } }, 500);
})();
"""

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path="/usr/bin/chromium", headless=True, args=[
            "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
            f"--use-file-for-fake-audio-capture={CFG.get('audio', '/home/ubuntu/lvwork/e2e/ans_fr_loop.wav')}",
            "--autoplay-policy=no-user-gesture-required", "--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1366, "height": 900}, permissions=["microphone"])
        await ctx.add_init_script(INIT)
        page = await ctx.new_page()
        page.on("pageerror", lambda e: log("pageerror", str(e)[:300]))
        page.on("console", lambda m: log("console", m.type, m.text[:300]) if ("[fr]" in m.text or m.type in ("warning", "error")) else None)
        await page.goto(CFG["url"], wait_until="domcontentloaded")
        await page.wait_for_timeout(1500)
        await page.click("#skipBtn")
        await page.wait_for_selector("#collect:not([hidden])")
        await page.fill("#cFirst", CFG["name"]); await page.fill("#cEmail", CFG["email"])
        await page.click("#collectForm button[type=submit]")
        await page.wait_for_timeout(1200)
        if await page.locator("details.more").count() and not await page.locator("#skills").is_visible():
            await page.click("details.more summary")
        await page.evaluate("""(W) => {
          const setv = (id, v) => { const e = document.getElementById(id); if (!e || !v) return;
            const o = [...e.options].find(o => o.value === v || o.text === v); if (!o) throw new Error(id + " option " + v);
            e.value = o.value; e.dispatchEvent(new Event("change", {bubbles: true})); };
          setv("role", W.role); setv("seniority", W.seniority); setv("company", W.company); setv("stage", W.stage); setv("lang", W.lang);
          const sk = document.getElementById("skills"); if (sk && W.skills) sk.value = W.skills;
          const wk = document.getElementById("weak"); if (wk && W.weak) wk.value = W.weak;
        }""", W)
        await page.wait_for_timeout(400)
        await page.click("#startBtn")
        await page.wait_for_selector("#scene:not([hidden])", timeout=60000)
        while True:
            await page.wait_for_timeout(2000)
            if "Entretien terminé" in (await page.inner_text("#status")).strip(): log("auto end"); break
            if time.time() - T0 > CFG.get("max_seconds", 200): log("timeout"); break
        await page.wait_for_timeout(3000)
        mon = await page.evaluate("window.__mon")
        json.dump(mon, open(f"{OUT}/perf.json", "w"))
        log("samples", len(mon["samples"]), "longtasks", len(mon["longtasks"]))
        await browser.close()

asyncio.run(main())
