#!/bin/bash
cd /home/ubuntu/lvwork/e2e
while ! grep -q RERUN_DONE series.log; do sleep 10; done
echo "== rerun3 (context v1.5 language)" | tee -a series.log
python3 run_all.py s01_cfo_en s04_commercial_es s05_cto_de s06_ops_it 2>&1 | tee -a series.log
echo RERUN3_DONE | tee -a series.log
