#!/bin/bash
cd /home/ubuntu/lvwork/e2e
while ! grep -q RERUN3_DONE series.log; do sleep 10; done
for s in ${SCEN:-s12_drh_fr s13_dg_fr s14_rd_fr}; do
  sleep 30
  echo "== tts $s" | tee -a series.log
  python3 admin.py http://127.0.0.1:8787 delete gilles.bonelli@gmail.com >/dev/null
  python3 e2e2.py $s/cfg.json > $s/run.log 2>&1
  grep -E "session |report|final" $s/run.log | cut -c1-200 | tee -a series.log
done
echo TTS_DONE | tee -a series.log
