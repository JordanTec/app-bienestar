"use strict";

const byId = (id) => document.getElementById(id);
const config = window.BIENESTAR_CONFIG;
const demo = !config.supabaseUrl && !config.publishableKey;
const ready = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.supabaseUrl)
  && /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey);
const dayLength = 86400000;
const batchSize = 100;
const anxietyLevels = [
  { face: "😄", name: "Muy baja" },
  { face: "🙂", name: "Baja" },
  { face: "😣", name: "Moderada" },
  { face: "😫", name: "Alta" },
  { face: "🤯", name: "Muy alta" },
];
const maxLevel = anxietyLevels.length;
const dateFormat = new Intl.DateTimeFormat("es-ES", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});
const shortDate = new Intl.DateTimeFormat("es-ES", {
  day: "numeric", month: "short", timeZone: "UTC",
});
const numberFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const patientSample = { id: "demo-patient", display_name: "Paciente de prueba", role: "patient" };
const demoPatients = [
  { ...patientSample, username: "paciente_demo", active: true },
  { id: "demo-second", display_name: "Segundo paciente de prueba", username: "paciente_dos", active: true },
];
const therapistSample = { id: "demo-therapist", display_name: "Terapeuta de prueba", role: "therapist" };
let token = null;
let profile = null;
let selectedId = null;
let entries = [];
let hasMore = false;
let period = 30;
let shown = 10;
let requestVersion = 0;
let editVersion = 0;
let assignedPatients = [];
const emailDomain = "@cuentas.bienestar.invalid";
const usernamePattern = /^[a-z0-9_]{3,32}$/;

function today() {
  const local = new Date();
  return new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()))
    .toISOString().slice(0, 10);
}

function daysBefore(date, days) {
  return new Date(Date.parse(date) - days * dayLength).toISOString().slice(0, 10);
}

const demoStorageKey = "bienestar-demo-entries";
const sampleEntries = demo ? loadDemoEntries() : [];

function loadDemoEntries() {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(demoStorageKey));
    if (Array.isArray(saved)) return saved;
  } catch {
    // The sample data remain available when browser storage is disabled.
  }
  return [2, 3, 2, 3, 4, 3, 2].map((level, index) => ({
    entry_date: daysBefore(today(), index + 1),
    level,
    note: index === 0 ? "Salí a caminar al final del día." : "",
  }));
}

async function api(path, { method = "GET", data, authenticated = true, prefer, accountOperation = false } = {}) {
  const headers = { apikey: config.publishableKey, Accept: "application/json" };
  if (authenticated) headers.Authorization = "Bearer " + token;
  if (data) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(config.supabaseUrl + path, {
    method, headers, body: data ? JSON.stringify(data) : undefined, cache: "no-store",
  });
  if (authenticated && response.status === 401) {
    closeSession("La sesión ha caducado. Vuelve a entrar.");
  }
  if (!response.ok) {
    if (accountOperation) {
      const result = await response.json().catch(() => null);
      if (typeof result?.error === "string") throw new Error(result.error);
    }
    throw new Error("No se pudo completar la operación. Vuelve a intentarlo.");
  }
  const body = await response.text();
  return body ? JSON.parse(body) : null;
}

function manageAccount(data) {
  return api("/functions/v1/patient-admin", { method: "POST", data, accountOperation: true });
}

function rest(table, filters, options) {
  return api("/rest/v1/" + table + "?" + new URLSearchParams(filters), options);
}

function setStatus(message) {
  byId("status").textContent = message;
}

function viewAccount(account) {
  profile = account;
  period = 30;
  byId("welcome").hidden = true;
  byId("passwordSetup").hidden = true;
  byId("dashboard").hidden = false;
  byId("logout").hidden = false;
  const patient = profile.role === "patient";
  byId("roleLabel").textContent = patient ? "Paciente" : "Terapeuta";
  byId("roleLabel").hidden = false;
  byId("greeting").textContent = demo ? "Modo demostración" : profile.display_name;
  byId("pageTitle").textContent = patient ? "Mi diario" : "Seguimiento de pacientes";
  byId("pageSubtitle").textContent = patient
    ? "Una puntuación por día. Puedes volver a editarla cuando quieras."
    : "Consulta la evolución y las anotaciones compartidas por cada paciente.";
  byId("entryCard").hidden = !patient;
  byId("patientChooser").hidden = patient;
  byId("day").max = today();
  byId("day").value = today();
}

function closeSession(message = "") {
  toggleReport(false);
  ++editVersion;
  token = null;
  profile = null;
  selectedId = null;
  window.monthlyReport?.setPatient(null);
  assignedPatients = [];
  byId("passwordSetup").hidden = true;
  byId("passwordForm").reset();
  byId("addPatientForm").reset();
  byId("addPatient").open = false;
  byId("patientStatus").textContent = "";
  byId("reportActions").hidden = true;
  byId("greeting").textContent = "";
  byId("patients").replaceChildren();
  byId("entryForm").reset();
  byId("loginForm").reset();
  byId("saveStatus").textContent = "";
  byId("welcome").hidden = false;
  byId("dashboard").hidden = true;
  byId("logout").hidden = true;
  byId("roleLabel").hidden = true;
  setStatus(message);
}

async function start(account) {
  viewAccount(account);
  if (account.role === "patient") {
    selectPatient(account.id);
    await loadDay();
    return;
  }
  await loadPatients();
}

async function loadPatients(preferredId) {
  const selector = byId("patients");
  selector.disabled = true;
  byId("deactivatePatient").hidden = true;
  const therapistId = profile.id;
  const patients = demo ? demoPatients : await rest("profiles", {
    select: "id,display_name,username,active", role: "eq.patient", order: "display_name.asc,id.asc",
  });
  if (profile?.id !== therapistId) return;
  assignedPatients = patients;
  selector.replaceChildren(...patients.map((patient) =>
    new Option(patient.display_name + (patient.active ? "" : " · Acceso desactivado"), patient.id)));
  selector.disabled = patients.length === 0;
  if (preferredId && patients.some((patient) => patient.id === preferredId)) selector.value = preferredId;
  selectPatient(selector.value || null);
  updatePatientControls();
}

function updatePatientControls() {
  const patient = assignedPatients.find((account) => account.id === selectedId);
  byId("deactivateForm").hidden = true;
  byId("deactivatePatient").hidden = !patient?.active;
  byId("patientStatus").textContent = patient?.username ? "Usuario: " + patient.username : "";
  if (!assignedPatients.length) {
    byId("patientStatus").textContent = "Todavía no tienes pacientes asignados.";
  }
}

async function fetchEntries(id, before) {
  if (demo) return id === patientSample.id ? sampleEntries.filter((entry) => !before || entry.entry_date < before) : [];
  const filters = {
    select: "entry_date,level,note",
    patient_id: "eq." + id,
    order: "entry_date.desc",
    limit: String(batchSize),
  };
  if (before) filters.entry_date = "lt." + before;
  return rest("entries", filters);
}

function toggleReport(open) {
  ++requestVersion;
  entries = [];
  hasMore = false;
  shown = 10;
  period = 30;
  byId("report").hidden = !open;
  const button = byId("reportButton");
  button.textContent = portalRole === "therapist"
    ? (open ? "Ocultar historial" : "Ver historial")
    : (open ? "Ocultar informe" : "Ver informe");
  button.setAttribute("aria-expanded", String(open));
  byId("history").replaceChildren();
  byId("chart").replaceChildren();
  byId("chartSummary").textContent = "";
  byId("older").hidden = true;
  setStatus("");
}

function selectPatient(id) {
  toggleReport(false);
  selectedId = id;
  byId("reportActions").hidden = !id;
  window.monthlyReport?.setPatient(assignedPatients.find((account) => account.id === id));
}

async function openReport() {
  toggleReport(true);
  const version = requestVersion;
  setStatus("Cargando informe…");
  try {
    const loaded = await fetchEntries(selectedId);
    if (version !== requestVersion) return;
    entries = loaded;
    hasMore = loaded.length === batchSize;
    setStatus("");
    render();
  } catch {
    if (version !== requestVersion) return;
    toggleReport(false);
    setStatus("No se pudo cargar el informe. Vuelve a intentarlo.");
  }
}

async function loadDay() {
  if (profile?.role !== "patient") return;
  const date = byId("day").value;
  const version = ++editVersion;
  const fields = byId("entryForm");
  const controls = [...fields.elements].filter((element) => element.id !== "day");
  for (const control of controls) control.disabled = true;
  fields.querySelectorAll("input[type=radio]").forEach((input) => { input.checked = false; });
  byId("note").value = "";
  byId("saveStatus").textContent = "";
  if (!date) return;
  try {
    const [existing] = demo ? sampleEntries.filter((entry) => entry.entry_date === date)
      : await rest("entries", {
        select: "entry_date,level,note", patient_id: "eq." + profile.id, entry_date: "eq." + date,
      });
    if (version !== editVersion || !profile) return;
    if (existing) {
      fields.querySelector('input[value="' + existing.level + '"]').checked = true;
      byId("note").value = existing.note;
    }
    for (const control of controls) control.disabled = false;
  } catch {
    if (version === editVersion) byId("saveStatus").textContent =
      "No se pudo cargar ese día. Cambia la fecha para volver a intentarlo.";
  }
}

function svg(tag, attributes, text = "") {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.textContent = text;
  return element;
}

function renderChart() {
  for (const button of document.querySelectorAll("[data-period]")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.period) === period));
  }
  const end = today();
  const start = daysBefore(end, period - 1);
  const visible = entries.filter((entry) => entry.entry_date >= start && entry.entry_date <= end)
    .reverse();
  const chart = byId("chart");
  chart.replaceChildren();
  chart.hidden = !visible.length;
  if (!visible.length) {
    byId("chartSummary").textContent = "Sin registros en este periodo.";
    return;
  }
  const average = visible.reduce((sum, entry) => sum + entry.level, 0) / visible.length;
  byId("chartSummary").textContent = visible.length + (visible.length === 1 ? " registro" : " registros")
    + " · Media " + numberFormat.format(average) + "/" + maxLevel;
  const x = (date) => 38 + 577 * (Date.parse(date) - Date.parse(start)) / (dayLength * (period - 1));
  const y = (level) => 185 - (level - 1) * 40;
  for (let value = 1; value <= maxLevel; value++) {
    chart.append(svg("line", { x1: 38, x2: 615, y1: y(value), y2: y(value), class: "gridline" }),
      svg("text", { x: 28, y: y(value) + 5, "text-anchor": "end" }, value));
  }
  chart.append(svg("text", { x: 38, y: 212 }, shortDate.format(new Date(start))),
    svg("text", { x: 615, y: 212, "text-anchor": "end" }, shortDate.format(new Date(end))));
  for (const [index, entry] of visible.entries()) {
    const previous = visible[index - 1];
    if (previous?.entry_date === daysBefore(entry.entry_date, 1)) {
      chart.append(svg("line", {
        x1: x(previous.entry_date), y1: y(previous.level),
        x2: x(entry.entry_date), y2: y(entry.level), class: "chart-line",
      }));
    }
    const point = svg("circle", { cx: x(entry.entry_date), cy: y(entry.level), r: 5, class: "chart-point" });
    point.append(svg("title", {}, dateFormat.format(new Date(entry.entry_date)) + " · " + entry.level + "/" + maxLevel));
    chart.append(point);
  }
}

function render() {
  renderChart();
  const history = byId("history");
  history.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Todavía no hay registros.";
    history.append(empty);
  }
  for (const entry of entries.slice(0, shown)) {
    const article = document.createElement("article");
    article.className = "history-row";
    const heading = document.createElement("div");
    heading.className = "history-title";
    const date = document.createElement("time");
    date.dateTime = entry.entry_date;
    date.textContent = dateFormat.format(new Date(entry.entry_date));
    const score = document.createElement("span");
    score.className = "score";
    score.textContent = entry.level + "/" + maxLevel;
    heading.append(date, score);
    if (profile.role === "patient") {
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Editar";
      edit.setAttribute("aria-label", "Editar el registro del " + date.textContent);
      edit.addEventListener("click", () => {
        byId("day").value = entry.entry_date;
        byId("day").focus();
        loadDay();
      });
      heading.append(edit);
    }
    article.append(heading);
    if (entry.note) {
      const note = document.createElement("p");
      note.textContent = entry.note;
      article.append(note);
    }
    history.append(article);
  }
  byId("older").hidden = shown >= entries.length && !hasMore;
}

for (const [index, option] of anxietyLevels.entries()) {
  const level = index + 1;
  const label = document.createElement("label");
  label.className = "level";
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "level";
  input.value = level;
  input.required = true;
  const caption = document.createElement("span");
  caption.className = "level-option";
  const face = document.createElement("span");
  face.className = "level-face";
  face.textContent = option.face;
  face.setAttribute("aria-hidden", "true");
  const number = document.createElement("span");
  number.className = "level-number";
  number.textContent = level;
  const name = document.createElement("span");
  name.className = "level-name";
  name.textContent = option.name;
  caption.append(face, number, name);
  label.append(input, caption);
  byId("levels").append(label);
}

byId("demoOptions").hidden = !demo;
byId("loginForm").hidden = !ready;
if (!demo && !ready) setStatus("La conexión con la base de datos aún no está configurada.");
byId("demoEnter").addEventListener("click", () =>
  start(portalRole === "patient" ? patientSample : therapistSample));
byId("logout").addEventListener("click", () => {
  if (token) api("/auth/v1/logout?scope=local", { method: "POST" }).catch(() => {});
  closeSession();
});
byId("day").addEventListener("change", loadDay);
byId("patients").addEventListener("change", (event) => {
  selectPatient(event.target.value);
  updatePatientControls();
});
byId("reportButton").addEventListener("click", () => {
  if (!byId("report").hidden) return toggleReport(false);
  if (selectedId) return openReport();
});

byId("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  const username = byId("username").value.trim().toLowerCase();
  if (!usernamePattern.test(username)) {
    button.disabled = false;
    setStatus("Introduce un nombre de usuario válido.");
    return;
  }
  const data = { email: username + emailDomain, password: byId("password").value };
  byId("password").value = "";
  setStatus("Iniciando sesión…");
  try {
    const session = await api("/auth/v1/token?grant_type=password", {
      method: "POST", data, authenticated: false,
    });
    token = session.access_token;
    const [account] = await rest("profiles", {
      select: "id,display_name,role,active,must_change_password", id: "eq." + session.user.id,
    });
    if (!account || !["patient", "therapist"].includes(account.role)) {
      closeSession("La cuenta todavía no tiene un perfil asignado.");
      return;
    }
    if (account.role !== portalRole) {
      api("/auth/v1/logout?scope=local", { method: "POST" }).catch(() => {});
      const access = account.role === "patient" ? "pacientes" : "terapeutas";
      closeSession("Esta cuenta corresponde al acceso de " + access + ". Abre su enlace para entrar.");
      return;
    }
    if (!account.active) {
      closeSession("El acceso de esta cuenta está desactivado.");
      return;
    }
    setStatus("");
    if (account.role === "patient" && account.must_change_password) {
      profile = account;
      byId("welcome").hidden = true;
      byId("passwordSetup").hidden = false;
      byId("logout").hidden = false;
      byId("currentPassword").focus();
      return;
    }
    await start(account);
  } catch {
    closeSession("No se pudo iniciar sesión. Revisa tus datos e inténtalo de nuevo.");
  } finally {
    button.disabled = false;
  }
});

byId("passwordForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (profile?.role !== "patient" || !profile.must_change_password) return;
  const password = byId("newPassword").value;
  if (password !== byId("confirmPassword").value) {
    setStatus("Las contraseñas nuevas deben coincidir.");
    return;
  }
  const button = event.submitter;
  button.disabled = true;
  try {
    await manageAccount({ action: "change-password", password, currentPassword: byId("currentPassword").value });
    if (token) api("/auth/v1/logout?scope=local", { method: "POST" }).catch(() => {});
    closeSession("Contraseña guardada. Entra con tu nombre de usuario y tu nueva contraseña.");
  } catch (error) {
    setStatus(error.message);
  } finally {
    byId("passwordForm").reset();
    button.disabled = false;
  }
});

byId("addPatientForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (profile?.role !== "therapist") return;
  const displayName = byId("patientName").value.trim();
  const username = byId("patientUsername").value.trim().toLowerCase();
  if (!displayName || !usernamePattern.test(username)) {
    setStatus("Revisa el nombre y el usuario.");
    return;
  }
  const button = event.submitter;
  const therapistId = profile.id;
  button.disabled = true;
  try {
    let created;
    if (demo) {
      if (demoPatients.some((patient) => patient.username === username)) {
        throw new Error("Ese nombre de usuario ya está en uso.");
      }
      created = { patientId: crypto.randomUUID() };
      demoPatients.push({ id: created.patientId, username, display_name: displayName, active: true });
    } else {
      created = await manageAccount({
        action: "create", displayName, username, password: byId("temporaryPassword").value,
      });
    }
    if (profile?.id !== therapistId) return;
    byId("addPatientForm").reset();
    byId("addPatient").open = false;
    try {
      await loadPatients(created.patientId);
      setStatus("Paciente creado. Comparte con el paciente su usuario y contraseña temporal.");
    } catch {
      setStatus("La cuenta se creó. Vuelve a entrar para actualizar la lista de pacientes.");
    }
  } catch (error) {
    setStatus(error.message);
  } finally {
    byId("temporaryPassword").value = "";
    button.disabled = false;
  }
});

byId("deactivatePatient").addEventListener("click", () => { byId("deactivateForm").hidden = false; });
byId("cancelDeactivate").addEventListener("click", () => { byId("deactivateForm").hidden = true; });
byId("deactivateForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (profile?.role !== "therapist") return;
  const patient = assignedPatients.find((account) => account.id === selectedId);
  if (!patient?.active) return;
  const therapistId = profile.id;
  const button = event.submitter;
  button.disabled = true;
  try {
    if (demo) patient.active = false;
    else await manageAccount({ action: "deactivate", patientId: patient.id });
    if (profile?.id !== therapistId) return;
    byId("deactivateForm").hidden = true;
    try {
      await loadPatients(patient.id);
      setStatus("Acceso desactivado. El historial sigue disponible.");
    } catch {
      setStatus("Acceso desactivado. Vuelve a entrar para actualizar la lista de pacientes.");
    }
  } catch (error) {
    setStatus(error.message);
  } finally {
    button.disabled = false;
  }
});

byId("entryForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (profile?.role !== "patient") return;
  const form = event.currentTarget;
  const version = editVersion;
  const button = event.submitter;
  const entry = {
    entry_date: byId("day").value,
    level: Number(new FormData(form).get("level")),
    note: byId("note").value.trim(),
  };
  if (!Number.isInteger(entry.level) || entry.level < 1 || entry.level > maxLevel) {
    byId("saveStatus").textContent = "Elige un nivel de ansiedad del 1 al 5.";
    return;
  }
  button.disabled = true;
  byId("saveStatus").textContent = "Guardando…";
  try {
    if (demo) {
      const index = sampleEntries.findIndex((item) => item.entry_date === entry.entry_date);
      if (index >= 0) sampleEntries.splice(index, 1);
      sampleEntries.push(entry);
      sampleEntries.sort((left, right) => right.entry_date.localeCompare(left.entry_date));
      try {
        window.sessionStorage.setItem(demoStorageKey, JSON.stringify(sampleEntries));
      } catch {
        // The current page can still display the demo entry without browser storage.
      }
    } else {
      await rest("entries", { on_conflict: "patient_id,entry_date" }, {
        method: "POST", data: { ...entry, patient_id: profile.id },
        prefer: "resolution=merge-duplicates,return=minimal",
      });
    }
    if (version !== editVersion || !profile) return;
    const wasLoaded = entries.some((item) => item.entry_date === entry.entry_date);
    if (!byId("report").hidden && (wasLoaded || !hasMore || entry.entry_date > entries.at(-1)?.entry_date)) {
      entries = entries.filter((item) => item.entry_date !== entry.entry_date).concat(entry);
      entries.sort((left, right) => right.entry_date.localeCompare(left.entry_date));
      render();
    }
    byId("saveStatus").textContent = "Registro guardado.";
  } catch {
    if (version === editVersion) byId("saveStatus").textContent =
      "No se pudo guardar. Conservamos el texto en el formulario para que vuelvas a intentarlo.";
  } finally {
    if (version === editVersion) button.disabled = false;
  }
});

for (const button of document.querySelectorAll("[data-period]")) {
  button.addEventListener("click", () => {
    period = Number(button.dataset.period);
    renderChart();
  });
}

byId("older").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const version = requestVersion;
  const target = shown + 10;
  button.disabled = true;
  try {
    if (target > entries.length && hasMore) {
      const older = await fetchEntries(selectedId, entries.at(-1).entry_date);
      if (version !== requestVersion) return;
      entries = entries.concat(older);
      hasMore = older.length === batchSize;
    }
    shown = target;
    render();
    setStatus("");
  } catch {
    if (version === requestVersion) setStatus("No se pudieron cargar los registros anteriores.");
  } finally {
    button.disabled = false;
  }
});
