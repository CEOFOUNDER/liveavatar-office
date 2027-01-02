#!/bin/bash
# curl-based admin helper (prod): adminc.sh delete|data|set|reset [email] [arg]
B=https://frcoach-api.gilles-bonelli.workers.dev
T=$(cat /home/ubuntu/lvwork/e2e/admin_token.txt)
H=(-H "X-Admin-Token: $T" -H "X-FR-CSRF: 1" -H "Content-Type: application/json")
case "$1" in
  data) curl -s -m 30 "${H[@]}" "$B/api/fr/admin/data" | python3 -c "import json,sys;d=json.load(sys.stdin);e='$2'.lower();print(json.dumps([a for a in d.get('accounts',[]) if a['email']==e],ensure_ascii=False))" ;;
  allowance) curl -s -m 30 "${H[@]}" "$B/api/fr/allowance?email=$2" ;;
  delete) curl -s -m 30 -X POST "${H[@]}" -d "{\"email\":\"$2\",\"action\":\"delete\"}" "$B/api/fr/admin/set" ;;
  set) curl -s -m 30 -X POST "${H[@]}" -d "{\"email\":\"$2\",\"action\":\"set\",\"minutes\":$3}" "$B/api/fr/admin/set" ;;
  reset) curl -s -m 30 -X POST "${H[@]}" -d "{\"email\":\"$2\",\"action\":\"reset\"}" "$B/api/fr/admin/set" ;;
  email) curl -s -m 30 "${H[@]}" "$B/api/fr/admin/email?id=$2" ;;
esac
echo
