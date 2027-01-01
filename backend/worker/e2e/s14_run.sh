#!/bin/bash
cd /home/ubuntu/lvwork/e2e
while ! grep -q PAID_DONE series.log; do sleep 10; done
sleep 40
echo "== s14 retry" | tee -a series.log
python3 admin.py http://127.0.0.1:8787 delete gilles.bonelli@gmail.com >/dev/null
python3 e2e2.py s14_rd_fr/cfg.json > s14_rd_fr/run.log 2>&1
grep -E "session |report|final" s14_rd_fr/run.log | cut -c1-200 | tee -a series.log
echo S14_DONE | tee -a series.log
