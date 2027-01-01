#!/bin/bash
cd /home/ubuntu/lvwork/e2e
while ! grep -q SERIES_DONE series.log; do sleep 20; done
BAD=$(grep -E "^s[0-9]+_[a-z_]+:" series.log | grep -E "Trop de demandes|chars=0|sent=None" | cut -d: -f1 | tr '\n' ' ')
BAD=$(grep -E "^s[0-9]+_[a-z_]+:" series.log | grep -E "Trop de demandes" | cut -d: -f1 | tr '\n' ' ')
echo "RERUN: $BAD" | tee -a series.log
[ -n "$BAD" ] && python3 run_all.py $BAD 2>&1 | tee -a series.log
echo "== s00 trial rerun" | tee -a series.log
python3 admin.py http://127.0.0.1:8787 delete gilles.bonelli@gmail.com >/dev/null
python3 e2e2.py s00_trial_fr/cfg.json > s00_trial_fr/run.log 2>&1
grep -E "session |close|report|final" s00_trial_fr/run.log | cut -c1-220 | tee -a series.log
echo RERUN_DONE | tee -a series.log
