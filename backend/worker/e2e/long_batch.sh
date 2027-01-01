#!/bin/bash
cd /home/ubuntu/lvwork/e2e
for s in "$@"; do
  [ -s $s/report.md ] || { echo "$s no report"; continue; }
  timeout 300 python3 long_report.py $s 2>&1 | tail -1
done
echo LONG_BATCH_DONE
