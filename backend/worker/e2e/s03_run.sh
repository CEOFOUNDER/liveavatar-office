#!/bin/bash
cd /home/ubuntu/lvwork/e2e
while ! grep -q S14_DONE series.log; do sleep 10; done
sleep 40
echo "== s03 rerun (capture v4.8)" | tee -a series.log
python3 admin.py http://127.0.0.1:8787 delete gilles.bonelli@gmail.com >/dev/null
python3 e2e2.py s03_drh_jd_file/cfg.json > s03_drh_jd_file/run.log 2>&1
grep -E "session |report|final" s03_drh_jd_file/run.log | cut -c1-200 | tee -a series.log
echo S03_DONE | tee -a series.log
