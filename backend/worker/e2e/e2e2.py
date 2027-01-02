"""Configurable end-to-end test of the visitor page with a fake microphone.
Usage: python3 e2e2.py <config.json>
config: {url, email, name, out, audio, wizard:{role,seniority,company,stage,skills,weak,lang,company_url,jd_text,jd_file},
         run_seconds, mode:"end"|"auto"|"offer", duration}
mode "end": click Terminer after run_seconds; "auto": wait for the end (trial exhausted);
mode "offer": choose the duration and start, expect the pricing proposal (#planOffer) instead of a session (insufficient balance).
"""
import asyncio, json, sys, time, re, urllib.request
from playwright.async_api import async_playwright

CFG = json.load(open(sys.argv[1]))
OUT = CFG["out"]
LOG = open(f"{OUT}/console.log", "w")
T0 = time.time()
W = CFG.get("wizard", {})

def log(*a):
    line = f"[{time.time() - T0:7.1f}s] " + " ".join(str(x) for x in a)
    print(line, flush=True); LOG.write(line + "\n"); LOG.flush()

KEY = [l.split("=", 1)[1].strip().strip('"') for l in open("/home/ubuntu/lvwork/cfworker/.dev.vars") if l.startswith("LIVEAVATAR_API_KEY=")][0]

def transcript(sid):
    req = urllib.request.Request(f"https://api.liveavatar.com/v1/sessions/{sid}/transcript", headers={"X-API-KEY": KEY})
    d = json.load(urllib.request.urlopen(req, timeout=30))
    rows = (d.get("data") or {}).get("transcript_data") or []
    out = []
    for t in rows:
        who = "Recruteur" if re.search(r"agent|avatar|heygen|assistant", t.get("role", ""), re.I) else "Candidat"
        if t.get("transcript"): out.append(f"{who} : {t['transcript'].strip()}")
    return "\n".join(out)

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path="/usr/bin/chromium", headless=True, args=[
            "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
            f"--use-file-for-fake-audio-capture={CFG.get('audio', '/home/ubuntu/lvwork/e2e/ans_fr.wav')}",
            "--autoplay-policy=no-user-gesture-required", "--no-sandbox"])
        ctx = await browser.new_context(viewport={"width": 1366, "height": 900}, permissions=["microphone"])
        page = await ctx.new_page()
        page.on("pageerror", lambda e: log("pageerror", str(e)[:300]))
        page.on("console", lambda m: log("console", m.type, m.text[:300]) if ("[fr] micro" in m.text or m.type in ("warning", "error")) else None)
        res = {"session": None, "report": None, "request": None}
        async def on_response(r):
            if "/api/fr/" in r.url:
                try:
                    d = await r.json()
                except Exception:
                    return
                path = r.url.split("?")[0].split("/api/")[1]
                if path.endswith("session") and r.request.method == "POST":
                    res["request"] = json.loads(r.request.post_data or "{}")
                    res["session"] = {k: d.get(k) for k in ("code", "session_id", "grant_minutes", "remaining_minutes", "message")}
                    log("session", json.dumps(res["session"]))
                elif path.endswith("allowance"):
                    log("allowance", json.dumps({k: d.get(k) for k in ("remaining_minutes", "limit_minutes", "used_minutes")}))
                elif path.endswith("report"):
                    res["report"] = d
                    try: res["exchange"] = json.loads(r.request.post_data or "{}").get("exchange") or ""
                    except Exception: res["exchange"] = ""
                    log("report", "sent=", d.get("sent"), "email_id=", d.get("email_id"), "err=", d.get("email_error"), "chars=", len(d.get("markdown", "")))
                elif path.endswith("close"):
                    log("close", json.dumps(d))
        page.on("response", on_response)
        await page.goto(CFG["url"], wait_until="domcontentloaded")
        await page.wait_for_timeout(1500)
        await page.click("#skipBtn")
        await page.wait_for_selector("#collect:not([hidden])")
        await page.fill("#cFirst", CFG["name"]); await page.fill("#cEmail", CFG["email"])
        await page.click("#collectForm button[type=submit]")
        await page.wait_for_timeout(1200)
        if await page.locator("details.more").count() and not await page.locator("#skills").is_visible():
            await page.click("details.more summary")
        if W.get("role"): await page.select_option("#role", label=W["role"])
        if W.get("seniority"): await page.select_option("#seniority", value=W["seniority"])
        if W.get("company"): await page.select_option("#company", label=W["company"])
        if W.get("stage"): await page.select_option("#stage", value=W["stage"])
        if W.get("lang"): await page.select_option("#lang", value=W["lang"])
        if W.get("skills"): await page.fill("#skills", W["skills"])
        if W.get("weak"): await page.fill("#weak", W["weak"])
        if W.get("company_url"): await page.fill("#companyUrl", W["company_url"])
        if W.get("jd_text"): await page.fill("#jdText", W["jd_text"])
        if W.get("jd_file"): await page.set_input_files("#jdFile", W["jd_file"])
        if CFG.get("duration"): await page.select_option("#duration", value=str(CFG["duration"]))
        await page.wait_for_timeout(500)
        await page.screenshot(path=f"{OUT}/1_page2.png", full_page=True)
        log("minNote:", (await page.inner_text("#minNote")).strip())
        await page.click("#startBtn")
        if CFG.get("mode") == "offer":
            await page.wait_for_selector("#planOffer:not([hidden])", timeout=30000)
            res["offer"] = True
            res["plan_text"] = (await page.inner_text("#planOffer")).strip()
            res["plan_href"] = await page.get_attribute("#planBtn", "href")
            res["status"] = (await page.inner_text("#status")).strip()
            res["stage"] = (await page.inner_text("#stageMsg")).strip() if await page.locator("#stageMsg").count() else ""
            await page.screenshot(path=f"{OUT}/3_offer.png", full_page=True)
            log("offer shown:", res["status"][:300])
            log("plan:", res["plan_text"][:300])
            json.dump(res, open(f"{OUT}/result.json", "w"), ensure_ascii=False, indent=1)
            await browser.close(); return
        await page.wait_for_selector("#scene:not([hidden])", timeout=60000)
        await page.wait_for_timeout(3000)
        await page.screenshot(path=f"{OUT}/2_scene.png")
        clock, captions, last = [], [], ""
        av_at = None
        res["mic_meter"] = []
        switched = False
        while True:
            await page.wait_for_timeout(1500)
            try: c = (await page.inner_text("#clockT")).strip()
            except Exception: c = ""
            if c != last:
                last = c; clock.append(c)
                cap = (await page.inner_text("#captions")).strip()
                captions.append(f"[{c}] {cap}"); log("clock", c, "|", cap[:200])
            try: w = await page.evaluate("document.getElementById('micLvlI').style.width")
            except Exception: w = ""
            if w and (not res["mic_meter"] or res["mic_meter"][-1] != w): res["mic_meter"].append(w)
            if CFG.get("mic_switch_at") and not switched and time.time() - T0 > CFG["mic_switch_at"]:
                switched = True
                await page.click("#micPickBtn"); await page.wait_for_timeout(800)
                await page.screenshot(path=f"{OUT}/2_micpick.png")
                log("micpick options", (await page.inner_text("#micPick")).replace("\n", " | "))
                btns = page.locator("#micPick button")
                await btns.nth(await btns.count() - 2).click(); await page.wait_for_timeout(1500)
                log("mic switched; toast:", (await page.inner_text("#toast")).strip())
            if av_at is None and time.time() - T0 > 18:
                # the avatar video track must flow into the hidden source video (chroma key input)
                av_at = await page.evaluate("(() => { const v = document.getElementById('source'); return { w: v.videoWidth, h: v.videoHeight, ready: v.readyState, paused: v.paused, t: v.currentTime }; })()")
                log("avatar video", json.dumps(av_at))
                res["avatar_video"] = av_at
                await page.screenshot(path=f"{OUT}/2_scene_avatar.png")
                try:
                    res["sender"] = await page.evaluate("""async () => { try { const p = window.__fr.room.localParticipant.getTrackPublication('microphone'); if (!p || !p.sender) return {none: true}; const st = await p.sender.getStats(); const o = {}; st.forEach(r => { if (r.type === 'outbound-rtp' && r.kind === 'audio') o.out = {bytesSent: r.bytesSent, packetsSent: r.packetsSent, audioLevel: r.audioLevel}; if (r.type === 'media-source' && r.kind === 'audio') o.src = {audioLevel: r.audioLevel, totalAudioEnergy: r.totalAudioEnergy}; }); return o; } catch (e) { return {err: String(e)}; } }""")
                    log("mic sender", json.dumps(res["sender"]))
                except Exception as e: log("mic sender err", e)
            if CFG.get("mode", "end") == "end" and time.time() - T0 > CFG.get("run_seconds", 60):
                log("clicking Terminer"); await page.click("#endBtn"); break
            if "Entretien terminé" in (await page.inner_text("#status")).strip():
                log("auto end"); break
            if time.time() - T0 > 400: log("timeout"); break
        for _ in range(60):
            await page.wait_for_timeout(2000)
            if res["report"] is not None: break
        await page.wait_for_timeout(4000)
        st = (await page.inner_text("#status")).strip()
        res["status"] = st
        res["offer"] = await page.locator("#offer").is_visible()
        res["plan_offer_after"] = await page.locator("#planOffer").is_visible()
        res["minNoteEnd"] = (await page.inner_text("#minNote")).strip() if await page.locator("#minNote").count() else ""
        await page.screenshot(path=f"{OUT}/3_end.png", full_page=True)
        if res["report"] and res["report"].get("markdown"):
            open(f"{OUT}/report.md", "w").write(res["report"]["markdown"])
        if res["session"] and res["session"].get("session_id"):
            for i in range(6):
                try:
                    t = transcript(res["session"]["session_id"])
                    if t: open(f"{OUT}/transcript.txt", "w").write(t + "\n"); break
                except Exception as e:
                    log("transcript retry", e)
                await page.wait_for_timeout(5000)
        if res.get("exchange"): open(f"{OUT}/exchange.md", "w").write(res["exchange"] + "\n")
        open(f"{OUT}/captions.txt", "w").write("\n".join(captions) + "\n")
        open(f"{OUT}/clock.json", "w").write(json.dumps(clock))
        res["request_wizard"] = (res.get("request") or {}).get("wizard")
        json.dump(res, open(f"{OUT}/result.json", "w"), ensure_ascii=False, indent=1)
        log("final status:", st)
        await browser.close()

asyncio.run(main())
