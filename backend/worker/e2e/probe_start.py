import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/chromium", headless=True, args=["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-file-for-fake-audio-capture=/home/ubuntu/lvwork/e2e/ans_fr_loop.wav", "--autoplay-policy=no-user-gesture-required"])
        pg = await b.new_page()
        pg.on("console", lambda m: print("console", m.type, m.text[:300]))
        pg.on("pageerror", lambda e: print("pageerror", str(e)[:400]))
        pg.on("requestfailed", lambda r: print("reqfail", r.url, r.failure))
        pg.on("response", lambda r: print("resp", r.status, r.url[:90]) if "/api/fr/" in r.url else None)
        await pg.goto("http://127.0.0.1:8080/frtest/index.html?probe=1")
        await pg.wait_for_timeout(1500)
        await pg.click("#skipBtn")
        await pg.wait_for_selector("#collect:not([hidden])")
        await pg.fill("#cFirst", "Claire"); await pg.fill("#cEmail", "probe2@example.com")
        await pg.click("#collectForm button[type=submit]")
        await pg.wait_for_timeout(1200)
        await pg.select_option("#role", label="Directrice / Directeur financier")
        await pg.wait_for_timeout(300)
        await pg.click("#startBtn")
        await pg.wait_for_timeout(8000)
        print("status:", (await pg.inner_text("#status")).strip()[:300])
        print("scene hidden:", await pg.locator("#scene").get_attribute("hidden"))
        await b.close()

asyncio.run(main())
