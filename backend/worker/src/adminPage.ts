/** Admin area (served at /api/fr/admin): opened with the private admin link only. */
export function adminPage() {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Administration · AI Coach Entretien Cadre</title>
<style>
body{margin:0;font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:#0e1420;color:#eef2f8}
main{max-width:1100px;margin:0 auto;padding:24px 16px 60px}
h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:0 0 8px}
.muted{color:#9fb0c7;font-size:13px}.ok{color:#7ddc9a}.r0{color:#ff8a7e;font-weight:700}.r2{color:#f2b544;font-weight:700}
nav{display:flex;gap:6px;margin:18px 0 4px;flex-wrap:wrap}nav button{font-weight:600}
nav button.on{background:#f2b544;color:#141414;border-color:#f2b544}
.panel{display:none}.panel.on{display:block}
table{width:100%;border-collapse:collapse;margin:12px 0}th,td{padding:8px 6px;border-bottom:1px solid #ffffff1a;text-align:left;font-size:14px;vertical-align:middle}
th{color:#9fb0c7;font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
input,select,textarea{background:#0b111c;color:#eef2f8;border:1px solid #ffffff26;border-radius:8px;padding:8px;font:inherit}
input.min{width:90px}input.email{width:230px}label{display:block;font-size:12px;color:#9fb0c7;margin:10px 0 3px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px 14px}
.wide{grid-column:1/-1}textarea{width:100%;box-sizing:border-box;min-height:60px}
button{font:inherit;border-radius:8px;padding:7px 10px;cursor:pointer;border:1px solid #ffffff26;background:#1b2638;color:#eef2f8;margin:2px}
button.p{background:#f2b544;color:#141414;border:0;font-weight:600}button.r{background:#b3261e;border:0;color:#fff}
.box{background:#16203380;border:1px solid #ffffff1f;border-radius:12px;padding:14px 16px;margin-top:18px}
#msg{min-height:20px;font-size:13px}.iban{font-family:ui-monospace,Menlo,Consolas,monospace;letter-spacing:.02em}
</style></head><body><main>
<h1>Administration</h1>
<p class="muted">AI Coach Entretien Cadre · <span id="who">lien administrateur</span></p>
<nav><button data-t="minutes" class="on">Minutes</button><button data-t="bank">Coordonnées bancaires</button><button data-t="sender">Envoi du compte rendu</button></nav>
<p id="msg"></p>

<section class="panel on" id="p-minutes">
<p class="muted">Chaque e-mail reçoit un essai gratuit de <b id="dflt">2</b> min. Un entretien réserve au plus 20 min ; les minutes non utilisées sont remboursées à la fin. Une session jamais fermée (onglet fermé) est débitée en entier après 22 min.</p>
<div class="box"><b>Ajouter un visiteur</b> (crée ou met à jour le crédit total)
<form id="add" style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
<input class="email" name="email" type="email" placeholder="claire@exemple.fr" required>
<input class="min" name="minutes" type="number" min="0" max="100000" step="1" value="30" required> minutes
<input name="note" type="text" maxlength="200" placeholder="note (facultatif)" style="width:220px">
<button class="p" type="submit">Définir le crédit</button></form></div>
<table><thead><tr><th>Email</th><th>Crédit (min)</th><th>Utilisé (min)</th><th>Restant (min)</th><th>Entretiens</th><th>Actions</th></tr></thead><tbody id="rows"></tbody></table>
<p class="muted">Rafraîchissement automatique toutes les 15 s.</p>
</section>

<section class="panel" id="p-bank">
<div class="box"><h2>Compte de versement</h2>
<p class="muted">Visible uniquement ici, par vous. Jamais publié sur GitHub ni affiché aux visiteurs. Chaque modification est conservée dans l'historique ci-dessous.</p>
<form id="bank"><div class="grid">
<div><label for="b-holder">Titulaire du compte</label><input id="b-holder" name="holder" maxlength="200" style="width:100%;box-sizing:border-box"></div>
<div><label for="b-bankName">Banque</label><input id="b-bankName" name="bankName" maxlength="200" style="width:100%;box-sizing:border-box"></div>
<div><label for="b-country">Pays (2 lettres, ex. FR, GB)</label><input id="b-country" name="country" maxlength="2" style="text-transform:uppercase;width:100%;box-sizing:border-box"></div>
<div><label for="b-currency">Devise</label><input id="b-currency" name="currency" maxlength="3" placeholder="EUR" style="text-transform:uppercase;width:100%;box-sizing:border-box"></div>
<div class="wide"><label for="b-iban">IBAN (affiché en entier seulement ici)</label><input id="b-iban" name="iban" maxlength="34" class="iban" autocomplete="off" style="width:100%;box-sizing:border-box"></div>
<div><label for="b-bic">BIC / SWIFT</label><input id="b-bic" name="bic" maxlength="11" autocomplete="off" style="text-transform:uppercase;width:100%;box-sizing:border-box"></div>
<div><label for="b-vatStatus">TVA</label><select id="b-vatStatus" name="vatStatus" style="width:100%">
<option value="">—</option><option>Hors champ TVA (UK / hors UE)</option><option>Assujetti à la TVA (FR)</option><option>Franchise en base de TVA</option><option>Autre</option></select></div>
<div><label for="b-vatNumber">N° de TVA (facultatif)</label><input id="b-vatNumber" name="vatNumber" maxlength="30" style="text-transform:uppercase;width:100%;box-sizing:border-box"></div>
<div><label for="b-payoutSchedule">Rythme de versement</label><select id="b-payoutSchedule" name="payoutSchedule" style="width:100%">
<option value="">—</option><option value="hebdomadaire">Hebdomadaire</option><option value="mensuel">Mensuel</option><option value="manuel">À la demande</option></select></div>
<div class="wide"><label for="b-notes">Notes (facultatif)</label><textarea id="b-notes" name="notes" maxlength="500"></textarea></div>
</div><p style="margin-top:14px"><button class="p" type="submit">Enregistrer</button> <span class="muted" id="bank-when"></span></p></form></div>
<h2 style="margin-top:22px">Historique des modifications</h2>
<table><thead><tr><th>Date</th><th>Par</th><th>Voie</th><th>Titulaire</th><th>IBAN</th></tr></thead><tbody id="bank-hist"></tbody></table>
</section>

<section class="panel" id="p-sender">
<div class="box"><h2>Envoi et réception des e-mails</h2>
<p class="muted">Deux adresses, même valeur par défaut (coach@seethenextmove.ai), enregistrées dans la base du Worker (Cloudflare D1). Resend ne sert qu'à l'envoi : changer le nom avant le @ sur un domaine vérifié ne demande aucun réglage Resend. Après chaque changement, la liste « À faire » indique l'étape restante : côté Resend pour l'envoi, côté messagerie du domaine (fournisseur des enregistrements MX) pour la réception.</p>
<form id="sender"><div class="grid">
<div class="wide"><b>Envoi</b> <span class="muted">champ « De » des comptes rendus</span></div>
<div><label for="s-name">Nom affiché</label><input id="s-name" name="name" maxlength="80" style="width:100%;box-sizing:border-box"></div>
<div><label for="s-email">Adresse d'envoi</label><input id="s-email" name="email" type="email" maxlength="120" required style="width:100%;box-sizing:border-box"></div>
<div class="wide" style="margin-top:12px"><b>Réception</b> <span class="muted">réponses (Reply-To) et adresse de contact de la page Confidentialité</span></div>
<div class="wide"><label for="s-reply">Adresse de réception</label><input id="s-reply" name="reply_to" type="email" maxlength="120" required style="width:100%;box-sizing:border-box"></div>
</div><p style="margin-top:14px"><button class="p" type="submit">Enregistrer</button> <span class="muted" id="sender-state"></span></p></form>
<div class="box" id="sender-advice" style="display:none"><b>À faire</b><ul id="advice-list" style="margin:6px 0 0;padding-left:20px"></ul></div>
<p class="muted" id="sender-domains"></p></div>
</section>
</main><script>
const Q=new URLSearchParams(location.search);
const T=Q.get("token")||"";
const H={"Content-Type":"application/json","X-FR-CSRF":"1"};if(T)H["X-Admin-Token"]=T;
const msg=document.getElementById("msg");
const n=(v)=>Number(v||0).toFixed(1).replace(/\\.0$/,"");
const dt=(v)=>v?new Date(v).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"}):"—";
function show(t,ok){msg.textContent=t;msg.className=ok?"ok":"r0";}
async function api(p,b){const r=await fetch("/api/fr/admin/"+p,b?{method:"POST",headers:H,body:JSON.stringify(b)}:undefined);const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||("erreur "+r.status));return d;}
function cell(t){const td=document.createElement("td");td.textContent=t==null?"":t;return td;}
document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>{document.querySelectorAll("nav button").forEach(x=>x.classList.toggle("on",x===b));document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("on",p.id==="p-"+b.dataset.t));msg.textContent="";(b.dataset.t==="bank"?loadBank:b.dataset.t==="sender"?loadSender:loadMinutes)();});
async function loadMinutes(){try{const d=await api("data");if(d.default_minutes!=null)document.getElementById("dflt").textContent=n(d.default_minutes);const tb=document.getElementById("rows");tb.innerHTML="";
 if(!d.accounts.length){const tr=document.createElement("tr");const td=cell("Aucun visiteur pour l'instant.");td.colSpan=6;tr.appendChild(td);tb.appendChild(tr);}
 for(const a of d.accounts){const tr=document.createElement("tr");tr.appendChild(cell(a.email));tr.appendChild(cell(n(a.limit)));
 tr.appendChild(cell(n(a.used)));const r=cell(n(a.remaining));r.className=a.remaining<=0?"r0":(a.remaining<5?"r2":"ok");tr.appendChild(r);tr.appendChild(cell(a.sessions));
 const td=document.createElement("td");const inp=document.createElement("input");inp.type="number";inp.min="0";inp.step="1";inp.placeholder="min";inp.className="min";inp.setAttribute("aria-label","minutes pour "+a.email);
 const mk=(label,cls,fn)=>{const b=document.createElement("button");b.textContent=label;if(cls)b.className=cls;b.onclick=async()=>{try{await fn();await loadMinutes();}catch(e){show(e.message);}};td.appendChild(b);};
 mk("Crédit total",null,()=>{const v=inp.value;if(v==="")throw new Error("Indiquez des minutes");return api("set",{email:a.email,action:"set",minutes:Number(v)});});
 mk("+ Ajouter","p",()=>{const v=inp.value;if(v==="")throw new Error("Indiquez des minutes");return api("set",{email:a.email,action:"add",minutes:Number(v)});});
 mk("Remettre à zéro",null,()=>api("set",{email:a.email,action:"reset"}));
 mk("Bloquer (0)","r",()=>api("set",{email:a.email,action:"set",minutes:0}));
 mk("Supprimer","r",()=>{if(!confirm("Supprimer "+a.email+" et toutes ses minutes ?"))throw new Error("Suppression annulée");return api("set",{email:a.email,action:"delete"});});
 tr.appendChild(td);tb.appendChild(tr);}
}catch(e){show(e.message);}}
document.getElementById("add").addEventListener("submit",async(ev)=>{ev.preventDefault();const f=new FormData(ev.target);try{await api("set",{email:f.get("email"),action:"set",minutes:Number(f.get("minutes")),note:f.get("note")});show("Crédit enregistré pour "+f.get("email"),true);ev.target.reset();await loadMinutes();}catch(e){show(e.message);}});
const BF=["holder","bankName","iban","bic","country","currency","vatStatus","vatNumber","payoutSchedule","notes"];
async function loadBank(){try{const d=await api("bank");for(const f of BF)document.getElementById("b-"+f).value=d.details[f]||"";
 const cur=document.getElementById("b-vatStatus");if(d.details.vatStatus&&![...cur.options].some(o=>o.value===d.details.vatStatus)){const o=document.createElement("option");o.value=o.textContent=d.details.vatStatus;cur.appendChild(o);}
 const ps=document.getElementById("b-payoutSchedule");if(d.details.payoutSchedule&&![...ps.options].some(o=>o.value===d.details.payoutSchedule)){const o=document.createElement("option");o.value=o.textContent=d.details.payoutSchedule;ps.appendChild(o);}
 document.getElementById("bank-when").textContent=d.details.updatedAt&&d.details.updatedBy?"Dernier enregistrement : "+dt(d.details.updatedAt)+" par "+d.details.updatedBy:"Aucun compte enregistré.";
 const tb=document.getElementById("bank-hist");tb.innerHTML="";if(!d.history.length){const tr=document.createElement("tr");const td=cell("Aucune modification pour l'instant.");td.colSpan=5;tr.appendChild(td);tb.appendChild(tr);}
 for(const h of d.history){const tr=document.createElement("tr");tr.appendChild(cell(dt(h.createdAt)));tr.appendChild(cell(h.actor));tr.appendChild(cell(h.method==="token"?"lien administrateur":"compte"));tr.appendChild(cell(h.holder));const td=cell(h.iban);td.className="iban";tr.appendChild(td);tb.appendChild(tr);}
}catch(e){show(e.message);}}
document.getElementById("bank").addEventListener("submit",async(ev)=>{ev.preventDefault();const f=new FormData(ev.target);const b={};BF.forEach(k=>b[k]=String(f.get(k)||"").trim());try{await api("bank",b);show("Coordonnées enregistrées.",true);await loadBank();}catch(e){show(e.message);}});
function showAdvice(list){const box=document.getElementById("sender-advice");const ul=document.getElementById("advice-list");ul.innerHTML="";if(!list||!list.length){box.style.display="none";return;}for(const t of list){const li=document.createElement("li");li.textContent=t;li.style.margin="4px 0";ul.appendChild(li);}box.style.display="block";}
function senderState(d){const st=document.getElementById("sender-state");const v=d.domain_verified;st.textContent=v===true?"Domaine "+d.domain+" vérifié dans Resend.":v===false?"Attention : domaine "+d.domain+" non vérifié dans Resend.":d.domain?(d.limited?"Domaine "+d.domain+" : clé Resend limitée à l'envoi, contrôle automatique impossible.":"Domaine "+d.domain+" : statut Resend indisponible."):"";st.className=v===true?"ok":v===false?"r0":"muted";
 const dl=document.getElementById("sender-domains");dl.textContent=d.resend_domains&&d.resend_domains.length?"Domaines Resend : "+d.resend_domains.map(x=>x.name+" ("+x.status+")").join(", "):"";}
async function loadSender(){try{const d=await api("settings");document.getElementById("s-name").value=d.from_name||"";document.getElementById("s-email").value=d.from_email||"";document.getElementById("s-reply").value=d.reply_to||"";senderState(d);}catch(e){show(e.message);}}
document.getElementById("sender").addEventListener("submit",async(ev)=>{ev.preventDefault();const f=new FormData(ev.target);try{const d=await api("settings",{email:String(f.get("email")||"").trim(),name:String(f.get("name")||"").trim(),reply_to:String(f.get("reply_to")||"").trim()});show(d.warning||"Enregistré. Envoi : "+d.from_name+" <"+d.from_email+"> · Réception : "+d.reply_to,!d.warning);senderState(d);showAdvice(d.advice);}catch(e){show(e.message);}});
loadMinutes();setInterval(()=>{if(document.getElementById("p-minutes").classList.contains("on")&&!document.hidden)loadMinutes();},15000);
</script></body></html>`;
}

export function notAdminPage() {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Administration · AI Coach Entretien Cadre</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:#0e1420;color:#eef2f8}
main{max-width:520px;padding:28px}.box{background:#162033;border:1px solid #ffffff1f;border-radius:14px;padding:22px 24px}h1{font-size:20px;margin:0 0 6px}p{margin:8px 0;color:#c9d5e5}a{color:#f2b544}</style></head>
<body><main><div class="box"><h1>Administration</h1><p>Espace réservé à l'administrateur.</p><p>Ouvrez cette page avec votre lien administrateur privé.</p><p><a href="../fr/">Retour au site</a></p></div></main></body></html>`;
}
