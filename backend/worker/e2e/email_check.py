"""Vérifie l'envoi du compte rendu pour chaque scénario : jeton signé (même HMAC que le Worker), requête de compte rendu
au Worker local avec les échanges capturés, puis contrôle de l'e-mail reçu par le faux Resend (destinataire, objet, HTML, 5 puces).
Usage: python3 email_check.py"""
import base64, glob, hashlib, hmac, json, os, re, time, urllib.request

E = "/home/ubuntu/lvwork/e2e"
KEY = [l.split("=", 1)[1].strip().strip('"') for l in open("/home/ubuntu/lvwork/cfworker/.dev.vars") if l.startswith("LIVEAVATAR_API_KEY=")][0]
WORKER = "http://127.0.0.1:8787"
b64 = lambda b: base64.urlsafe_b64encode(b).decode().rstrip("=")


def token(sid, email):
    p = {"s": [sid], "e": email, "exp": int(time.time() * 1000) + 6 * 3600 * 1000}
    b = b64(json.dumps(p).encode())
    return b + "." + b64(hmac.new(KEY.encode(), ("report:" + b).encode(), hashlib.sha256).digest())


def post(path, body, headers=None):
    req = urllib.request.Request(WORKER + path, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **(headers or {})})
    try:
        return json.loads(urllib.request.urlopen(req, timeout=150).read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b"{}")


rows = []
import sys
ONLY = sys.argv[1:]
for d in sorted(glob.glob(f"{E}/s[01][0-9]_*")):
    name = os.path.basename(d)
    if ONLY and name not in ONLY:
        continue
    if not os.path.exists(f"{d}/result.json"):
        continue
    r = json.load(open(f"{d}/result.json"))
    sid = (r.get("session") or {}).get("session_id")
    w = (r.get("request") or {}).get("wizard") or {}
    ex = open(f"{d}/exchange.md").read() if os.path.exists(f"{d}/exchange.md") else ""
    t0 = time.time()
    out = post("/api/fr/report", {"report_token": token(sid, "gilles.bonelli@gmail.com"), "wizard": w, "exchange": ex})
    eid = out.get("email_id") or ""
    mail = {}
    if eid:
        try:
            req = urllib.request.Request(f"http://127.0.0.1:8788/emails/{eid}")
            mail = json.loads(urllib.request.urlopen(req, timeout=10).read())
        except Exception as e:
            mail = {"error": str(e)}
        html = ""
        p = f"{E}/mock_resend/{eid}.json"
        if os.path.exists(p):
            html = json.load(open(p)).get("html", "")
        bullets = len(re.findall(r"<li>", html.split("Vos 5 points")[1])) if "Vos 5 points" in html else 0
        bullets = re.split(r"</ul>", html.split("Vos 5 points")[1])[0].count("<li>") if "Vos 5 points" in html else 0
    else:
        bullets = 0
        html = ""
    row = {"scenario": name, "code": out.get("code"), "sent": out.get("sent"), "email_id": eid, "to": mail.get("to"), "last_event": mail.get("last_event"),
           "subject": mail.get("subject"), "html_chars": len(html), "bullets": bullets, "footer": "décision de recrutement" in html,
           "words": len(re.findall(r"\S+", out.get("markdown") or "")), "secs": round(time.time() - t0, 1), "error": out.get("email_error") or out.get("message")}
    open(f"{d}/report_checked.md", "w").write(out.get("markdown") or "")
    rows.append(row)
    print(json.dumps(row, ensure_ascii=False), flush=True)
json.dump(rows, open(f"{E}/email_check.json", "w"), ensure_ascii=False, indent=1)
ok = sum(1 for r in rows if r["sent"] and r["email_id"] and r["bullets"] == 5)
print(f"EMAIL_OK {ok}/{len(rows)}")
