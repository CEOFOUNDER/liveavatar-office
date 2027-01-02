# End-to-end test (visitor page, fake microphone)

1. `python3 -m playwright install chromium` (or use `/usr/bin/chromium`).
2. `LIVEAVATAR_API_KEY` is optional (transcript export only).
3. `saxe_v5_cfg.json`: visitor page, Bob / gilles.bonelli@gmail.com, all page-2 fields, SaxeCap job file, 150 s then « Terminer ».
4. `mkdir -p /home/ubuntu/lvwork/e2e/run_e2e && python3 e2e2.py saxe_v5_cfg.json` (≈ 3 min). Outputs: `result.json` (session, report answer, e-mail id), `report.md`, `exchange.md`, screenshots.
5. Admin helper: `adminc.sh delete|data|allowance|set <email> [minutes]` reads the admin token from `admin_token.txt` next to it (never committed).
6. Detailed report: the free e-mail arrives only if Workers AI has quota (reset 00:00 UTC on the free plan). The PDF is built by the cron from `pdf_jobs` within 60 s and served at `GET /api/fr/detail/pdf?t=<token>` (admin token: 200, anonymous: 402).
