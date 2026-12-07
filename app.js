(() => {
"use strict";
const P = window.PLAN || {title:"PGW Planspiel",intro:"",days:[],roles:[],materials:[],sources:[]};
const app = document.getElementById("app");
document.title = P.title;
const cfg = String(window.PGW_API || "").replace(/\/+$/, "");
const backendOk = cfg ? /^https:\/\//i.test(cfg) : location.protocol !== "file:";
const phases = [];
(P.days || []).forEach((d, di) => (d.phases || []).forEach((p, pi) => phases.push({d, di, p, pi})));
const q = new URLSearchParams(location.search);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
  return e;
}
const clear = n => { while (n.firstChild) n.removeChild(n.firstChild); };
const mount = (...n) => { clear(app); app.append(...n); };
const fmt = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
};
const api = async (path, opt = {}) => {
  const headers = {};
  if (opt.body) headers["Content-Type"] = "application/json";
  if (opt.token) headers.Authorization = "Bearer " + opt.token;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  let r;
  try {
    r = await fetch(cfg + path, {method: opt.method || "GET", headers,
      body: opt.body ? JSON.stringify(opt.body) : undefined, cache: "no-store", signal: controller.signal});
  } finally { clearTimeout(timeout); }
  let data = null;
  try { data = await r.json(); } catch {}
  return {status: r.status, ok: r.ok, data};
};
const validState = s => s && Number.isInteger(s.phase) && s.phase >= 0 && s.phase <= 15 && Number.isInteger(s.revision);
const remainingOf = (s, now = Date.now()) => s.deadline != null ? s.deadline - now : s.remaining;
const roomUrl = (room, role) => {
  const u = new URL(location.href.split("#")[0]);
  u.search = ""; u.hash = "";
  u.searchParams.set("raum", room);
  if (role) u.searchParams.set("rolle", role);
  return u.href;
};
const cleanUrl = () => location.href.split(/[?#]/, 1)[0];
const courseRoles = P.besetzung.flatMap(group => group.ids.map(id => P.roles.find(role => role.id === id)));
const matList = idx => {
  const items = (idx || []).map(i => P.materials[i]).filter(Boolean);
  if (!items.length) return null;
  return h("div", {}, items.map(m => h("details", {}, h("summary", {}, m.title), m.text ? h("p", {}, m.text) : null,
    m.url ? h("p", {}, h("a", {href: m.url, target: "_blank", rel: "noopener"}, "Material öffnen")) : null)));
};
function roleOrientation(ph, role) {
  if (ph.p.showRole === false) return null;
  const group = P.besetzung.find(group => group.ids.includes(role.id));
  const deputies = group?.votes ?? P.reserveDeputies.includes(role.id);
  const description = deputies
    ? "Du bist im Ausschuss dabei und stimmst im Plenum mit ab."
    : "Du bringst deine Perspektive in die Gespräche und die Anhörung ein.";
  const station = ph.p.rotation
    ? (group ? (P.fachrundeStart.includes(role.id) ? "Fachrunde" : "Lobbygespräche") : "Zuteilung durch die Lehrkraft")
    : null;
  return h("section", {}, h("h3", {}, group?.title || "Deine Rolle"), h("p", {}, description),
    station ? h("p", {}, h("strong", {}, "Deine Startstation: " + station), " · Wechsel nach 15 Minuten.") : null,
    h("details", {}, h("summary", {}, "Wen kann ich ansprechen?"),
      h("ul", {}, P.besetzung.map(group => h("li", {},
        group.title + " · " + group.ids.map(id => P.roles.find(item => item.id === id).title).join(", "))))));
}

const timePlan = steps => steps?.length
  ? h("ul", {}, steps.map(([minutes, task]) => h("li", {}, h("strong", {}, minutes + " Min. · "), task)))
  : null;

const taskView = (ph, role) => {
  const work = ph.p.roleWork?.[role.id] ?? ph.p;
  const page = ph.p.roleMaterial && P.roleMaterialPages[role.id];
  const indices = new Set([...ph.p.materials, ...(work.materials ?? [])]);
  if (page) indices.add(page - 61);
  const materials = matList([...indices]);
  const preparation = timePlan(work.steps ?? ph.p.steps);
  return h("div", {},
  h("div", {class:"phase-heading"}, h("p", {class:"phase-label"}, `${ph.d.title} · ${ph.p.min} Min.`), h("h2", {tabindex:"-1", id:"phase-h"}, ph.p.title)),
  work.task ? h("section", {class:"assignment"}, h("h3", {}, "Arbeitsauftrag"), h("p", {}, work.task), h("strong", {}, "Dein Ergebnis"), h("p", {}, work.product)) : null,
  preparation ? h("section", {}, h("h3", {}, "Deine Zeiteinteilung"), preparation) : null,
  roleOrientation(ph, role),
  h("section", {}, h("h3", {}, "Materialien dieser Phase"),
    ph.p.showRole === false ? null : h("p", {}, h("a", {href: role.source.url, target: "_blank", rel: "noopener"}, "Deine " + role.source.title)),
    materials));

};

function student(room, roleId) {
  const role = (P.roles || []).find(r => r.id === roleId);
  if (!roleId) {
    mount(h("main", {}, h("h1", {}, P.title), h("p", {}, "Raum " + room), h("h2", {}, "Rolle wählen"),
      h("ul", {}, courseRoles.map(r => h("li", {}, h("a", {href: roomUrl(room, r.id)}, r.title))))));
    return;
  }
  if (!role) {
    mount(h("main", {}, h("h1", {}, "Unbekannte Rolle"), h("p", {role: "alert"}, "Die Rolle „" + roleId + "“ gibt es nicht."),
      h("a", {href: roomUrl(room)}, "Rolle neu wählen")));
    return;
  }
  const status = h("p", {role: "status", "aria-live": "polite"}, "Verbinde …");
  const clock = h("p", {class: "clock"});
  const body = h("div");
  mount(h("main", {}, h("h1", {}, P.title), h("p", {}, `Raum ${room} · ${role.title}`), status, clock, body));
  let last = null, shownPhase = null, dead = false;
  const tick = () => {
    if (!last) return;
    const r = remainingOf(last);
    const phase = phases[last.phase];
    const label = "Restzeit: " + fmt(r ?? phase.p.min * 60000);
    if (clock.textContent !== label) clock.textContent = label;
  };
  const ticker = setInterval(tick, 500);
  const render = s => {
    if (shownPhase === s.phase) return;
    shownPhase = s.phase;
    const ph = phases[s.phase];
    clear(body);
    if (!ph) { body.append(h("p", {}, "Für diese Phase liegt kein Inhalt vor.")); return; }
    body.append(taskView(ph, role));
  };
  const poll = async () => {
    if (dead) return;
    try {
      const r = await api("/api/rooms/" + encodeURIComponent(room));
      if (r.status === 404) {
        dead = true;
        clearInterval(ticker);
        clear(body);
        clock.textContent = "";
        status.textContent = "Dieser Raum existiert nicht (mehr). Bitte Link prüfen.";
        status.setAttribute("role", "alert");
        return;
      }
      if (!r.ok || !validState(r.data)) throw new Error("bad");
      const s = r.data;
      if (!last || s.revision >= last.revision) { last = s; render(s); tick(); }
      const label = "Verbunden · " + phases[s.phase].p.title;
      if (status.textContent !== label) status.textContent = label;
    } catch {
      status.textContent = last ? "Verbindung unterbrochen – zuletzt bekannte Phase wird angezeigt. Neuer Versuch läuft …"
        : "Verbindung nicht möglich. Neuer Versuch läuft …";
    }
    setTimeout(poll, 1500 + Math.random() * 500);
  };
  poll();
}

/* ---------- Manual student access ---------- */
function manualPage(roleId) {
  const role = courseRoles.find(item => item.id === roleId);
  if (!role) {
    mount(h("main", {}, h("h1", {}, P.title),
      h("p", {}, h("a", {href: "https://pgw-planspiel-buergerversicherung.arne-frohwitter.chatgpt.site/"}, "Lehrkraftansicht öffnen")),
      h("h2", {}, "Rolle wählen"),
      h("p", {}, "Wähle die Rolle, die dir zugeteilt wurde. Für einen Live-Raum brauchst du den Link deiner Lehrkraft."),
      h("ul", {}, courseRoles.map(item => {
        const url = new URL(location.href);
        url.search = "";
        url.searchParams.set("rolle", item.id);
        return h("li", {}, h("a", {href: url.href}, item.title));
      }))));
    return;
  }
  const view = h("div");
  const phaseSelector = h("select", {id: "manual-phase", onchange: () => {
    clear(view);
    if (phaseSelector.value) view.append(taskView(phases[Number(phaseSelector.value) - 1], role));
  }}, h("option", {value:""}, "Phase auswählen"),
      phases.map((phase, index) => h("option", {value: index + 1},
        `${phase.di + 1}.${phase.pi + 1} ${phase.p.title}`)));
  mount(h("main", {}, h("h1", {}, P.title), h("p", {}, role.title),
    h("section", {}, h("label", {for: "manual-phase"}, "Aktuelle Phase"),
      h("p", {}, "Wähle die Phase, die deine Lehrkraft ansagt."), phaseSelector), view));
}

const room = q.get("raum");
const role = q.get("rolle");
if (room && cfg && backendOk) student(room, role);
else if (room) mount(h("main", {}, h("h1", {}, P.title), h("p", {}, "Für diese Seite ist kein Live-Dienst eingerichtet."),
  h("a", {href: cleanUrl() + (role ? "?rolle=" + encodeURIComponent(role) : "")}, "Zur manuellen Phasenwahl")));
else manualPage(role);
})();
