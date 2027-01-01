"""Admin helper for the AI Coach tests.
Usage: python3 admin.py <worker_url> delete|set|add|reset|data|email|allowance [email] [minutes|id]
The admin token is derived in the Worker from LIVEAVATAR_API_KEY (HMAC-SHA256, "fr-admin-v1"); it is never printed.
"""

import os
DEV_VARS = os.environ.get("DEV_VARS", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".dev.vars"))
E2E_DIR = os.path.dirname(os.path.abspath(__file__))
import hashlib, hmac, json, re, sys, urllib.parse, urllib.request

BASE = sys.argv[1].rstrip("/")
CMD = sys.argv[2]
EMAIL = sys.argv[3] if len(sys.argv) > 3 else ""
ARG = sys.argv[4] if len(sys.argv) > 4 else ""

def key():
    for l in open(DEV_VARS):
        if l.startswith("LIVEAVATAR_API_KEY="):
            return l.split("=", 1)[1].strip().strip('"')
    raise SystemExit("no key")

TOKEN = hmac.new(key().encode(), b"fr-admin-v1", hashlib.sha256).hexdigest()

def call(path, body=None):
    req = urllib.request.Request(BASE + path, method="POST" if body is not None else "GET",
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", "X-Admin-Token": TOKEN, "X-FR-CSRF": "1"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

if CMD == "allowance":
    st, d = call("/api/fr/allowance?email=" + urllib.parse.quote(EMAIL))
elif CMD == "data":
    st, d = call("/api/fr/admin/data")
    if st == 200 and EMAIL:
        d = [a for a in d["accounts"] if a["email"] == EMAIL.lower()]
elif CMD == "email":
    st, d = call("/api/fr/admin/email?id=" + urllib.parse.quote(ARG))
elif CMD == "add":
    st, d = call("/api/fr/admin/set", {"email": EMAIL, "action": "add", "minutes": float(ARG)})
else:  # delete, reset, set
    b = {"email": EMAIL, "action": CMD}
    if CMD == "set": b["minutes"] = float(ARG)
    st, d = call("/api/fr/admin/set", b)
print(json.dumps({"http": st, "body": d}, ensure_ascii=False))
