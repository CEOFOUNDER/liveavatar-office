"""Faux serveur Resend pour les tests locaux : enregistre chaque e-mail envoyé (JSON + HTML) et répond comme l'API Resend.
POST /emails -> {"id": "mock-..."}; GET /emails/{id} -> statut "delivered" simulé. Port 8788."""
import json, os, re, time, uuid
from http.server import BaseHTTPRequestHandler, HTTPServer

OUT = "/home/ubuntu/lvwork/e2e/mock_resend"
os.makedirs(OUT, exist_ok=True)
SENT = {}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, code, obj):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_POST(self):
        if not self.path.startswith("/emails"):
            return self._json(404, {"message": "not found"})
        if not self.headers.get("Authorization", "").startswith("Bearer "):
            return self._json(401, {"statusCode": 401, "message": "Missing API key"})
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        eid = "mock-" + uuid.uuid4().hex[:20]
        rec = {"id": eid, "to": body.get("to"), "from": body.get("from"), "subject": body.get("subject"), "received_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
        open(f"{OUT}/{eid}.json", "w").write(json.dumps({**rec, "html": body.get("html", "")}, ensure_ascii=False, indent=1))
        SENT[eid] = rec
        with open(f"{OUT}/log.jsonl", "a") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
        return self._json(200, {"id": eid})

    def do_GET(self):
        m = re.match(r"^/emails/([A-Za-z0-9-]+)$", self.path)
        if not m:
            return self._json(404, {"message": "not found"})
        r = SENT.get(m.group(1)) or {"id": m.group(1), "to": ["?"], "created_at": "2027-01-01T00:00:00Z"}
        return self._json(200, {**r, "last_event": "delivered"})


HTTPServer(("127.0.0.1", 8788), H).serve_forever()
