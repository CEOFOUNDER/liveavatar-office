#!/usr/bin/env python3
"""Context v1.8: the bilingual purpose sentence is spoken inside the opening line (opening_text template ${purpose_line}).

The v1.7 rule asked the model to say purpose_line after the welcome, but the avatar's first turn is the fixed
opening_text, and the model skipped the sentence. v1.8 puts it in opening_text itself and tells the model not to repeat it.
Usage: python3 ctx_update2.py <base_context_id> <voice_agent_id>
"""
import json, sys, urllib.request

KEY = [l.split("=", 1)[1].strip().strip('"') for l in open("/home/ubuntu/lvwork/cfworker/.dev.vars") if l.startswith("LIVEAVATAR_API_KEY=")][0]
API = "https://api.liveavatar.com"
OPENING = ("Bonjour, je suis votre AI Coach Entretien Cadre. Bienvenue, et merci de prendre ce temps. "
           "${purpose_line} Avant de commencer, comment tallez-vous aujourd'hui ?")
OLD_RULE_START = "- **Annonce de l'objectif (purpose_line) :**"
NEW_RULE = ("- **Objectif annoncé dans l'accueil :** purpose_line est déjà dit dans l'ouverture. Ne le répète pas. "
            "Enchaîne directement sur la première question.\n")


def req(method, path, body=None):
    r = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(),
                               headers={"X-API-KEY": KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r) as f:
            return f.status, json.loads(f.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def main():
    ctx_id, agent_id = sys.argv[1], sys.argv[2]
    st, d = req("GET", f"/v1/contexts/{ctx_id}")
    if st != 200:
        sys.exit(f"GET context {st} {d}")
    c = d["data"]
    prompt = c["prompt"]
    if OLD_RULE_START in prompt:
        s = prompt.index(OLD_RULE_START)
        e = prompt.find("\n", s)
        prompt = prompt[:s] + NEW_RULE.rstrip("\n") + prompt[e:]
    elif NEW_RULE.split(":**")[0] not in prompt:
        prompt = prompt.rstrip() + "\n" + NEW_RULE
    name = c["name"].replace("v1.7", "v1.8")
    st, d = req("POST", "/v1/contexts", {"name": name, "prompt": prompt, "opening_text": OPENING})
    if st not in (200, 201):
        sys.exit(f"POST context {st} {d}")
    new = d["data"]["id"]
    print("new context", new, d["data"].get("name"), "required", len(d["data"].get("required_dynamic_variables", [])), "opening", d["data"].get("opening_text"))
    st, a = req("GET", f"/v1/voice_agents/{agent_id}")
    conf = a["data"]["agent_configuration"]
    conf["context_id"] = new
    st, u = req("PATCH", f"/v1/voice_agents/{agent_id}", {"name": a["data"]["name"], "agent_configuration": conf})
    print("agent patch", st, u.get("code"))
    st, v = req("GET", f"/v1/voice_agents/{agent_id}")
    print("readback context", v["data"]["agent_configuration"]["context_id"], "updated", v["data"]["updated_at"])


if __name__ == "__main__":
    main()
