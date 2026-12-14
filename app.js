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
  const u = new URL("./", location.href);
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

function teacher() {
  const pwPage = "https://pgw-planspiel-buergerversicherung.arne-frohwitter.chatgpt.site/lehrkraft-passwort";
  const sessionKey = "pgw:teacher-room";
  const roomPattern = /^[a-f0-9]{24}$/;
  const requestedRoom = (q.get("raum") || "").trim().toLowerCase();
  const keyPattern = /^[a-f0-9]{64}$/;
  const readLink = url => {
    const params = new URLSearchParams(new URL(url).hash.slice(1));
    return {room:params.get("raum"), key:params.get("schluessel")};
  };
  const validRoom = data => data && roomPattern.test(data.room) && keyPattern.test(data.key);
  const remember = data => { try { sessionStorage.setItem(sessionKey,JSON.stringify(data)); } catch {} };
  const forget = () => { try { sessionStorage.removeItem(sessionKey); } catch {} };
  const copy = async (value, button) => {
    try {
      await navigator.clipboard.writeText(value);
      button.textContent = "Kopiert";
    } catch { window.prompt("Link kopieren",value); }
  };
  const linkRow = (title, href) => h("li",{class:"link-row"},
    h("a",{href,target:"_blank",rel:"noopener"},title),
    h("button",{type:"button","aria-label":"Link kopieren für "+title,onclick:e=>copy(href,e.currentTarget)},"Kopieren"));
  const homeLink = () => h("a",{href:"./"},"Zur Startseite");

  function signIn(message) {
    const password = h("input",{id:"password",type:"password",required:true,autocomplete:"current-password",spellcheck:"false"});
    const submit = h("button",{type:"submit",class:"primary"},requestedRoom?"Bestehenden Raum öffnen":"Raum eröffnen");
    const roomInput = h("input",{id:"existing-room",type:"text",autocapitalize:"none",autocomplete:"off",spellcheck:"false",
      oninput:e=>{submit.textContent = e.target.value.trim() ? "Bestehenden Raum öffnen" : "Raum eröffnen";}});
    roomInput.value = requestedRoom;
    const status = h("p",{role:"status"},message || "");
    const form = h("form",{onsubmit:async e=>{
      e.preventDefault();
      const existing = roomInput.value.trim().toLowerCase();
      if (existing && !roomPattern.test(existing)) {
        status.textContent = "Prüfe die Raumnummer. Sie hat 24 Zeichen.";
        roomInput.focus();
        return;
      }
      submit.disabled = true;
      status.textContent = existing ? "Raum wird geöffnet …" : "Raum wird eröffnet …";
      try {
        const path = existing ? "/api/rooms/"+existing+"/recovery" : "/api/rooms";
        const response = await api(path,{method:"POST",token:password.value.trim(),body:existing?undefined:{}});
        if (response.status === 401) { status.textContent = "Das Passwort stimmt nicht."; return; }
        if (response.status === 404 && existing) { status.textContent = "Der Raum wurde nicht gefunden oder ist abgelaufen."; return; }
        if (response.status === 429) { status.textContent = "Aktuell sind zu viele Räume geöffnet."; return; }
        const data = {room:response.data?.room,key:response.data?.teacherKey};
        if (!response.ok || !validRoom(data) || !validState(response.data?.state)) throw new Error();
        password.value = "";
        if (requestedRoom) history.replaceState(null,"",cleanUrl());
        remember(data);
        dashboard(data,response.data.state);
      } catch { status.textContent = "Der Raumdienst ist gerade nicht erreichbar."; }
      finally { submit.disabled = false; }
    }},h("label",{for:"existing-room"},"Raumnummer (für bestehende Räume)"),roomInput,
      h("label",{for:"password"},"Lehrkraftpasswort"),password,submit,status);
    mount(h("main",{},h("h1",{},"Planspiel Lobbyismus"),h("section",{},h("h2",{},"Lehrkraftzugang"),
      h("p",{},"Trage die Raumnummer ein, um ein laufendes Planspiel fortzusetzen. Für einen neuen Raum lass das Feld leer."),form,
      h("p",{},h("a",{href:pwPage,target:"_blank",rel:"noopener"},"Lehrkraftpasswort abrufen"))),
      h("p",{},homeLink())));
  }

  function dashboard(data, initial) {
    const {room,key} = data;
    const endpoint = "/api/rooms/" + room;
    const recovery = cleanUrl() + "#raum=" + room + "&schluessel=" + key;
    const noteKey = "pgw:lesson-note:" + room;
    let state = initial;
    let teacherContent = null;
    let busy = false, projected = false, closed = false;
    const status = h("p",{role:"status"},"Lade Raum …");
    const clock = h("p",{class:"clock","aria-live":"off"});
    const board = h("div",{class:"teacher-grid"});
    const note = h("textarea",{id:"lesson-note",rows:4,oninput:e=>{
      try { localStorage.setItem(noteKey,e.target.value); } catch {}
    }});
    try { note.value = localStorage.getItem(noteKey) || ""; } catch {}
    const studentLinks = h("section",{class:"roster"},
      h("h2",{},"Rollenlinks für 17 Schüler*innen"),
      h("p",{},"Verteile pro Person einen Link. Die Schüleransichten folgen deiner Phasenauswahl."),
      h("div",{class:"roster-grid"},P.besetzung.map(group=>h("section",{},
        h("h3",{},group.title),h("ul",{},group.ids.map(id=>{
          const role = courseRoles.find(item=>item.id===id);
          return linkRow(role.title,roomUrl(room,id));
        }))))),
      h("details",{},h("summary",{},"Weitere Originalrollen"),h("ul",{},
        P.roles.filter(role=>!courseRoles.includes(role)).map(role=>linkRow(role.title,roomUrl(room,role.id))))));
    const betweenLessons = h("details",{},h("summary",{},"Spielstand aufbewahren"),
      h("p",{},"Öffne diesen Raum später erneut mit seiner Raumnummer und deinem Lehrkraftpasswort. Mit dem privaten Lehrkraftlink gelangst du direkt zur Steuerung."),
      h("button",{type:"button",onclick:e=>copy(recovery,e.currentTarget)},"Privaten Lehrkraftlink kopieren"));
    const leave = h("button",{type:"button",onclick:()=>{close(); signIn();}},"Lehrkraftansicht sperren");
    mount(h("main",{},h("h1",{},"Planspiel Lobbyismus · Lehrkraft"),h("p",{},"Raum " + room),status,board));

    function close() {
      closed = true;
      clearInterval(ticker);
      clearInterval(checker);
      forget();
    }
    function tick() {
      if (!state) return;
      clock.textContent = fmt(remainingOf(state) ?? phases[state.phase].p.min * 60000);
    }
    const ticker = setInterval(tick,500);
    async function update(change) {
      if (busy || closed || !state) return;
      busy = true;
      const body = {...change,revision:state.revision};
      draw();
      try {
        const response = await api(endpoint,{method:"PATCH",token:key,body});
        if (response.ok && validState(response.data)) {
          state = response.data;
          status.textContent = "Für den Kurs freigegeben.";
        } else if (response.status === 409 && validState(response.data?.state)) {
          state = response.data.state;
          status.textContent = "Der Raum wurde inzwischen geändert. Prüfe den neuen Stand.";
        } else if (response.status === 401 || response.status === 404) {
          close();
          signIn("Der Lehrkraftzugang für diesen Raum ist abgelaufen.");
        } else {
          status.textContent = "Die Änderung wurde vom Raumdienst nicht bestätigt.";
        }
      } catch { status.textContent = "Verbindung unterbrochen. Der Raumstand wird erneut geprüft."; }
      finally { busy = false; if (!closed) draw(); }
    }
    function jump(phase) {
      if (phases[phase]) update({phase,deadline:null,remaining:phases[phase].p.min * 60000});
    }
    function timer(action) {
      const phase = state.phase;
      const full = phases[phase].p.min * 60000;
      const remaining = Math.max(0,remainingOf(state) ?? full);
      if (action === "start" && remaining > 0) update({phase,deadline:Date.now()+remaining,remaining:null});
      if (action === "pause") update({phase,deadline:null,remaining});
      if (action === "reset") update({phase,deadline:null,remaining:full});
    }
    function draw() {
      clear(board);
      if (!state) return;
      const phase = phases[state.phase];
      const running = state.deadline !== null;
      const title = phase.d.title + " · " + phase.p.title;
      const controls = [
        h("button",{type:"button",disabled:busy||state.phase===0,onclick:()=>jump(state.phase-1)},"Zurück"),
        h("button",{type:"button",class:"primary",disabled:busy||state.phase===phases.length-1,onclick:()=>jump(state.phase+1)},"Weiter")
      ];
      const toggleTimer = h("button",{type:"button",disabled:busy,onclick:()=>timer(running?"pause":"start")},running?"Pause":"Start");
      tick();
      if (projected) {
        board.append(h("section",{class:"projected"},h("h2",{},title),clock,phase.p.task?h("p",{},phase.p.task):null,
          controls,toggleTimer,h("button",{type:"button",onclick:()=>{projected=false;draw();}},"Projektion beenden")));
        return;
      }
      const minutesInput = h("input",{id:"timer-minutes",type:"number",inputmode:"numeric",min:1,max:120,step:1,required:true,disabled:busy});
      const timerForm = h("form",{onsubmit:e=>{
        e.preventDefault();
        const duration = minutesInput.valueAsNumber * 60000;
        if (!minutesInput.checkValidity() || !Number.isInteger(duration)) return;
        update({phase:state.phase,deadline:running?Date.now()+duration:null,remaining:running?null:duration});
      }},h("label",{for:"timer-minutes"},"Restzeit in Minuten"),minutesInput,
        h("button",{type:"submit",disabled:busy},"Zeit übernehmen"));
      const guide = teacherContent?.phases?.[state.phase];
      const privateMaterials = (guide?.materials ?? []).map(index=>teacherContent.materials[index]).filter(Boolean);
      board.append(h("section",{class:"phase-control"},h("h2",{},"Aktuelle Phase"),h("p",{},title),
        h("label",{for:"jump"},"Zu Phase springen"),h("select",{id:"jump",disabled:busy,onchange:e=>jump(Number(e.target.value))},
          phases.map(({di,pi,p},index)=>h("option",{value:index,selected:index===state.phase},(di+1)+"."+(pi+1)+" "+p.title))),controls),
        h("section",{},h("h2",{},"Timer"),clock,toggleTimer,
          h("button",{type:"button",disabled:busy,onclick:()=>timer("reset")},"Zurücksetzen"),
          h("button",{type:"button",onclick:()=>{projected=true;draw();}},"Projektion"),
          timerForm),
        h("section",{},h("h2",{},"Moderation und Materialien"),guide?.guide?h("p",{},guide.guide):null,
          timePlan(phase.p.steps),
          privateMaterials.map(m=>h("p",{},h("a",{href:m.url,target:"_blank",rel:"noopener"},m.title))),
          matList([...new Set([...phase.p.materials,...Object.values(phase.p.roleWork ?? {}).flatMap(work=>work.materials ?? [])])])),
        studentLinks,h("section",{},h("h2",{},"Notizen"),h("label",{for:"lesson-note"},"Nur auf diesem Gerät gespeichert"),note),
        betweenLessons,leave);
    }
    let polling = false;
    async function refresh() {
      if (closed || busy || polling) return;
      polling = true;
      try {
        const response = await api(endpoint,{token:key});
        if (closed) return;
        if (response.status === 401 || response.status === 404) {
          close(); signIn("Der Raum wurde nicht gefunden oder ist abgelaufen."); return;
        }
        if (!response.ok || !validState(response.data)) throw new Error();
        let changed = !state || response.data.revision > state.revision;
        if (changed) state = response.data;
        if (!teacherContent) {
          const content = await api(endpoint+"/teacher",{token:key});
          if (closed) return;
          if (!content.ok || !Array.isArray(content.data?.phases)) throw new Error();
          teacherContent = content.data;
          changed = true;
        }
        if (status.textContent !== "Für den Kurs freigegeben.") status.textContent = "";
        if (changed) draw();
      } catch { if (!closed) status.textContent = "Der Raumdienst ist gerade nicht erreichbar."; }
      finally { polling = false; }
    }
    const checker = setInterval(refresh,3500);
    draw();
    refresh();
  }

  let data;
  const hasPrivateLink = Boolean(location.hash);
  if (hasPrivateLink) {
    data = readLink(location.href);
    history.replaceState(null,"",cleanUrl());
  } else {
    try {data = JSON.parse(sessionStorage.getItem(sessionKey));} catch {}
  }
  if (validRoom(data) && (hasPrivateLink || !requestedRoom || data.room === requestedRoom)) {
    remember(data);
    dashboard(data);
  } else signIn();
}

const room = q.get("raum");
const role = q.get("rolle");
if (location.pathname.endsWith("/lehrkraft.html")) teacher();
else if (room && cfg && backendOk) student(room, role);
else if (room) mount(h("main", {}, h("h1", {}, P.title),
  h("p", {role:"alert"}, "Der Raumdienst ist gerade nicht erreichbar. Versuche es gleich über deinen Rollenlink erneut.")));
else mount(h("main", {}, h("h1", {}, P.title),
  h("p", {}, "Öffne den Raum- oder Rollenlink deiner Lehrkraft. Dort erscheint die freigegebene Phase automatisch."),
  h("p", {}, h("a", {href:"./lehrkraft.html"}, "Lehrkraftansicht öffnen"))));
})();
