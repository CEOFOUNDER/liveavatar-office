#!/bin/bash
cd /home/ubuntu/lvwork/e2e
while ! grep -q TTS_DONE series.log; do sleep 10; done
N=$(wc -c < s01_cfo_en/report.md 2>/dev/null || echo 0)
if [ "${N:-0}" -lt 300 ]; then
  echo "== s01 retry" | tee -a series.log
  sleep 45
  python3 admin.py http://127.0.0.1:8787 delete gilles.bonelli@gmail.com >/dev/null
  python3 e2e2.py s01_cfo_en/cfg.json > s01_cfo_en/run.log 2>&1
  grep -E "session |report|final" s01_cfo_en/run.log | cut -c1-200 | tee -a series.log
fi
sleep 30
echo "== s11 paid 10 min" | tee -a series.log
python3 admin.py http://127.0.0.1:8787 delete gilles.bonelli@gmail.com >/dev/null
python3 admin.py http://127.0.0.1:8787 add gilles.bonelli@gmail.com 7
python3 e2e2.py s11_paid_cfo_fr/cfg.json > s11_paid_cfo_fr/run.log 2>&1
grep -E "session |close|report|final|clicking" s11_paid_cfo_fr/run.log | cut -c1-220 | tee -a series.log
python3 admin.py http://127.0.0.1:8787 data gilles.bonelli@gmail.com | cut -c1-200 | tee -a series.log
echo PAID_DONE | tee -a series.log
