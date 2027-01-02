#!/usr/bin/env python3
"""Adds the bilingual purpose rule (${purpose_line}) to the LiveAvatar interview context and repoints the voice agent.

Usage: python3 ctx_update.py <context_id> <voice_agent_id>
LiveAvatar has no in-place context update for these accounts (PUT /v1/contexts -> 405), so the context is
copied under a new name, the rule is added, and the voice agent is repointed with PATCH /v1/voice_agents/<id>.
The Worker binding FR_CADRES_AGENT keeps the voice agent id, so nothing changes in the Worker.
"""
import json, os, sys, urllib.request

KEY = [l.split("=", 1)[1].strip().strip('"') for l in open("/home/ubuntu/lvwork/cfworker/.dev.vars") if l.startswith("LIVEAVATAR_API_KEY=")][0]
API = "https://api.liveavatar.com"
RULE = ("- **Annonce de l'objectif (purpose_line) :** si purpose_line n'est pas vide, dis-le mot pour mot, juste après l'accueil et avant la première question : "
        "« ${purpose_line} » Puis enchaîne directement sur la première question. Si purpose_line est vide, ne dis rien de plus.\n")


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
    if "${purpose_line}" not in prompt:
        anchor = "- **Règle de langue non négociable :**"
        prompt = prompt.replace(anchor, RULE + anchor, 1) if anchor in prompt else prompt.rstrip() + "\n" + RULE
        if "${purpose_line}" not in prompt:
            sys.exit("anchor not found")
    name = c["name"]
    if not name.endswith("v1.7"):
        name = name.replace("v1.6", "v1.7").replace("v1.5", "v1.6")
    st, d = req("POST", "/v1/contexts", {"name": name, "prompt": prompt, "opening_text": c["opening_text"]})
    if st not in (200, 201):
        sys.exit(f"POST context {st} {d}")
    new = d["data"]["id"]
    print("new context", new, d["data"].get("name"), "required", len(d["data"].get("required_dynamic_variables", [])))
    st, a = req("GET", f"/v1/voice_agents/{agent_id}")
    if st != 200:
        sys.exit(f"GET agent {st} {a}")
    conf = a["data"]["agent_configuration"]
    conf["context_id"] = new
    st, u = req("PATCH", f"/v1/voice_agents/{agent_id}", {"name": a["data"]["name"], "agent_configuration": conf})
    print("agent patch", st, u.get("code"), (u.get("data") or {}).get("agent_configuration", {}).get("context_id"))
    st, v = req("GET", f"/v1/voice_agents/{agent_id}")
    print("readback context", v["data"]["agent_configuration"]["context_id"], "updated", v["data"]["updated_at"])


if __name__ == "__main__":
    main()
