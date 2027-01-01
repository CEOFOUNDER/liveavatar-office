"""Probe: does the avatar speak? Records every caption change and the RMS level of the avatar video track.
Usage: python3 probe.py <page_url> <email> <audio> <seconds> [lang]"""
import asyncio, sys, time, json
from playwright.async_api import async_playwright
URL, EMAIL, AUDIO, SECS = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
LANG = sys.argv[5] if len(sys.argv) > 5 else "fr"
INIT = """
window.__caps = [];
new MutationObserver(() => { const c = document.getElementById('captions'); if (c) { const t = c.textContent.trim(); if (t && (window.__caps.length === 0 || window.__caps[window.__caps.length-1][1] !== t)) window.__caps.push([Math.round(performance.now()/100)/10, t]); } })
  .observe(document, {subtree: true, childList: true, characterData: true});
window.__rms = 0; window.__rmsMax = 0;
setInterval(() => { const v = document.getElementById('source'); if (!v || window.__ac) return; try { window.__ac = new AudioContext(); const s = window.__ac.createMediaElementSource(v); const a = window.__ac.createAnalyser(); a.fftSize = 1024; s.connect(a); a.connect(window.__ac.destination); const buf = new Float32Array(a.fftSize);
  setInterval(() => { a.getFloatTimeDomainData(buf); let e = 0; for (const x of buf) e += x*x; const r = Math.sqrt(e/buf.length); window.__rms = r; window.__rmsMax = Math.max(window.__rmsMax, r); }, 100); } catch (e) {} }, 500);
"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", headless=True, args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-audio-capture={AUDIO}", "--autoplay-policy=no-user-gesture-required", "--no-sandbox"])
        ctx = await b.new_context(permissions=["microphone"]); page = await ctx.new_page()
        await page.add_init_script(INIT)
        await page.goto(URL); await page.wait_for_timeout(1200)
        await page.click("#skipBtn"); await page.fill("#cFirst", "Claire"); await page.fill("#cEmail", EMAIL)
        await page.click("#collectForm button[type=submit]"); await page.wait_for_timeout(1000)
        if await page.locator("details.more").count() and not await page.locator("#skills").is_visible(): await page.click("details.more summary")
        await page.select_option("#lang", value=LANG)
        await page.click("#startBtn"); await page.wait_for_selector("#scene:not([hidden])", timeout=60000)
        t0 = time.time(); peaks = []
        while time.time() - t0 < SECS:
            await page.wait_for_timeout(500)
            r = await page.evaluate("window.__rms"); peaks.append(round(r, 3))
        caps = await page.evaluate("window.__caps")
        await page.click("#endBtn"); await page.wait_for_timeout(4000)
        print(json.dumps({"caps": caps, "rms_peak": max(peaks or [0]), "rms_samples_over_0.01": sum(1 for x in peaks if x > 0.01), "n": len(peaks)}, ensure_ascii=False, indent=0))
        await b.close()
asyncio.run(main())
