"use strict";

function createMonthlyReport() {
  byId("reportActions").insertAdjacentHTML("beforebegin", `
    <section id="monthlyReport" class="card monthly-card" aria-labelledby="monthlyHeading" hidden>
      <h2 id="monthlyHeading">Informe mensual de ansiedad</h2>
      <form id="monthForm" class="monthly-controls">
        <label>Mes <select id="reportMonth"></select></label>
        <label>Año <input id="reportYear" type="number" min="1900" step="1" required></label>
        <button type="submit" class="primary" aria-controls="monthlyResults">Preparar informe</button>
      </form>
      <p id="monthlyStatus" role="status"></p>
      <div id="monthlyResults" hidden>
        <article class="monthly-page" aria-labelledby="monthlyTitle">
          <header class="monthly-header">
            <p class="monthly-brand">Bienestar <span>·</span> Seguimiento individual</p>
            <h2 id="monthlyTitle">Informe mensual de ansiedad</h2>
            <p id="monthlyPeriod" class="monthly-period"></p>
          </header>
          <dl class="monthly-meta">
            <div><dt>Paciente</dt><dd id="monthlyPatient"></dd></div>
            <div><dt>Terapeuta</dt><dd id="monthlyTherapist"></dd></div>
            <div><dt>Fecha de emisión</dt><dd id="monthlyIssued"></dd></div>
          </dl>
          <dl class="monthly-metrics">
            <div><dt>Días con registro</dt><dd id="monthlyDays"></dd></div>
            <div><dt>Puntuación media</dt><dd id="monthlyMean"></dd></div>
            <div><dt>Días con nivel 4 o 5</dt><dd id="monthlyHigh"></dd></div>
          </dl>
          <section class="monthly-section">
            <h3>Valoración global</h3>
            <p id="monthlyGlobalText"></p>
          </section>
          <section class="monthly-section">
            <h3>Evolución diaria</h3>
            <figure class="monthly-figure" id="monthlyTimeline">
              <svg id="monthlyTrend" viewBox="0 0 640 164" role="img"></svg>
              <figcaption>Escala de 1 a 5. Los días sin registro se dejan en blanco.</figcaption>
            </figure>
            <p id="monthlyDailyText"></p>
          </section>
          <div class="monthly-analysis-grid">
            <section class="monthly-section">
              <h3>Evolución por periodos</h3>
              <figure class="monthly-figure" id="monthlyPeriodsChart">
                <svg id="monthlyPeriods" viewBox="0 0 410 150" role="img"></svg>
                <figcaption>Media de los días registrados en cada tramo. La cifra entre paréntesis indica cuántos días se registraron.</figcaption>
              </figure>
              <p id="monthlyBlocksText"></p>
            </section>
            <section class="monthly-section">
              <h3>Distribución por nivel</h3>
              <figure class="monthly-figure" id="monthlyDistribution">
                <svg id="monthlyBars" viewBox="0 0 410 132" role="img"></svg>
              </figure>
              <p id="monthlyLevelsText"></p>
            </section>
          </div>
          <section class="monthly-section">
            <h3>Posibles patrones y seguimiento</h3>
            <p id="monthlyPatternsText"></p>
          </section>
          <footer class="monthly-footer">
            <span>Documento confidencial</span><span>Fuente · Autorregistros del paciente</span>
          </footer>
        </article>
        <div class="monthly-editor">
          <details id="monthlyNotes" hidden>
            <summary>Anotaciones del paciente en este mes</summary>
            <div id="monthlyNotesList"></div>
          </details>
          <details id="monthlyEdits">
            <summary>Editar valoración y seguimiento</summary>
            <div id="monthlyFields"></div>
          </details>
          <button type="button" class="primary" id="monthlyPdf">Guardar PDF</button>
        </div>
      </div>
    </section>
  `);

  const monthFormat = new Intl.DateTimeFormat("es-ES", { month: "long", timeZone: "UTC" });
  const monthYearFormat = new Intl.DateTimeFormat("es-ES", {
    month: "long", year: "numeric", timeZone: "UTC",
  });
  const monthPicker = byId("reportMonth");
  const yearPicker = byId("reportYear");
  const status = byId("monthlyStatus");
  const results = byId("monthlyResults");
  const notes = byId("monthlyNotes");
  const notesList = byId("monthlyNotesList");
  const fields = Object.fromEntries([
    ["Global", "Valoración global"],
    ["Daily", "Evolución diaria"],
    ["Blocks", "Evolución por periodos"],
    ["Levels", "Distribución por nivel"],
    ["Patterns", "Posibles patrones y seguimiento"],
  ].map(([key, title]) => {
    const label = document.createElement("label");
    label.textContent = title;
    const input = document.createElement("textarea");
    input.id = "monthly" + key + "Edit";
    input.rows = key === "Patterns" ? 6 : 3;
    input.maxLength = 1800;
    label.append(input);
    byId("monthlyFields").append(label);
    const output = byId("monthly" + key + "Text");
    input.addEventListener("input", () => { output.textContent = input.value.trim(); });
    return [key, { input, output }];
  }));
  const prepare = byId("monthForm").querySelector("button");
  let currentPatient = null;
  let request = 0;
  let preparedMonth = null;

  for (let month = 1; month <= 12; month++) {
    monthPicker.add(new Option(monthFormat.format(new Date(Date.UTC(2020, month - 1, 1))), month));
  }

  function clearReport() {
    ++request;
    preparedMonth = null;
    prepare.disabled = false;
    results.hidden = true;
    notes.open = false;
    notes.hidden = true;
    notesList.replaceChildren();
    byId("monthlyTrend").replaceChildren();
    byId("monthlyBars").replaceChildren();
    byId("monthlyPeriods").replaceChildren();
    byId("monthlyEdits").open = false;
    for (const id of ["monthlyPatient", "monthlyTherapist", "monthlyPeriod", "monthlyIssued",
      "monthlyDays", "monthlyMean", "monthlyHigh"]) byId(id).textContent = "";
    for (const { input, output } of Object.values(fields)) {
      input.value = "";
      output.textContent = "";
    }
    status.textContent = "";
  }

  function setPatient(account) {
    clearReport();
    currentPatient = profile?.role === "therapist" ? account : null;
    byId("monthlyReport").hidden = !currentPatient;
    const [year, month] = today().split("-").map(Number);
    yearPicker.max = year;
    yearPicker.value = year;
    monthPicker.value = month;
  }

  async function loadMonth(event) {
    event.preventDefault();
    if (!currentPatient || profile?.role !== "therapist") return;
    clearReport();
    const version = request;
    const year = Number(yearPicker.value);
    const month = Number(monthPicker.value);
    const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
    const previousStart = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    const issued = today();
    if (start > issued) {
      status.textContent = "Selecciona un mes que ya haya comenzado.";
      return;
    }
    const lastDay = daysBefore(end, 1);
    const through = issued < lastDay ? issued : lastDay;
    prepare.disabled = true;
    status.textContent = "Cargando los registros para la valoración…";
    try {
      const rows = demo
        ? (currentPatient.id === patientSample.id ? sampleEntries : [])
        : await rest("entries", {
          select: "entry_date,level,note",
          patient_id: "eq." + currentPatient.id,
          and: "(entry_date.gte." + previousStart + ",entry_date.lte." + through + ")",
          order: "entry_date.asc",
        });
      if (version !== request) return;
      const records = rows.filter(({ entry_date }) => entry_date >= start && entry_date <= through)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date));
      const previous = rows.filter(({ entry_date }) => entry_date >= previousStart && entry_date < start);
      renderMonth(records, previous, { start, lastDay, through, issued, previousStart });
      preparedMonth = start.slice(0, 7);
      results.hidden = false;
      status.textContent = "Informe preparado. Puedes editar la valoración y guardar el PDF.";
    } catch {
      if (version === request) status.textContent = "No se pudo preparar el informe. Vuelve a intentarlo.";
    } finally {
      if (version === request) prepare.disabled = false;
    }
  }

  function renderMonth(records, previous, { start, lastDay, through, issued, previousStart }) {
    const total = records.length;
    const counts = Array(maxLevel).fill(0);
    for (const { level } of records) counts[level - 1]++;
    const high = counts.slice(3).reduce((sum, count) => sum + count, 0);
    const average = total ? reportNumber.format(reportMean(records)) : "—";
    const daysElapsed = Number(through.slice(-2));
    const daysInMonth = Number(lastDay.slice(-2));
    const label = monthYearFormat.format(new Date(start));
    byId("monthlyPeriod").textContent = label[0].toUpperCase() + label.slice(1)
      + (through < lastDay ? " · Datos hasta el día " + daysElapsed : "");
    byId("monthlyPatient").textContent = currentPatient.display_name;
    byId("monthlyTherapist").textContent = profile.display_name;
    byId("monthlyIssued").textContent = dateFormat.format(new Date(issued));
    byId("monthlyDays").textContent = total + " de " + daysElapsed;
    byId("monthlyMean").textContent = total ? average + " / " + maxLevel : average;
    byId("monthlyHigh").textContent = total ? high : "—";
    byId("monthlyTimeline").hidden = !total;
    byId("monthlyPeriodsChart").hidden = !total;
    byId("monthlyDistribution").hidden = !total;
    const blocks = monthBlocks(records, daysElapsed);
    if (total) {
      drawTimeline(records, daysInMonth);
      drawPeriods(blocks);
      drawDistribution(counts);
    }
    const previousLabel = monthFormat.format(new Date(previousStart));
    const draft = evaluateMonth(records, previous, counts, blocks, daysElapsed, previousLabel,
      Number(daysBefore(start, 1).slice(-2)));
    for (const [key, value] of Object.entries(draft)) {
      fields[key].input.value = value;
      fields[key].output.textContent = value;
    }
    for (const entry of records.filter(({ note }) => note?.trim())) {
      const row = document.createElement("div");
      row.className = "history-row";
      const date = document.createElement("strong");
      date.textContent = dateFormat.format(new Date(entry.entry_date)) + " · " + entry.level + "/5";
      const note = document.createElement("p");
      note.textContent = entry.note;
      row.append(date, note);
      notesList.append(row);
    }
    notes.hidden = !notesList.childElementCount;
  }

  function drawTimeline(records, daysInMonth) {
    const chart = byId("monthlyTrend");
    chart.setAttribute("aria-label", "Puntuaciones por día. " + records.map(({ entry_date, level }) =>
      "Día " + Number(entry_date.slice(-2)) + ", nivel " + level).join(". "));
    const x = (day) => 38 + (day - 1) * 584 / (daysInMonth - 1);
    const y = (level) => 133 - (level - 1) * 29;
    for (let level = 1; level <= maxLevel; level++) {
      chart.append(svg("line", { x1: 38, x2: 622, y1: y(level), y2: y(level), class: "gridline" }),
        svg("text", { x: 24, y: y(level) + 5, "text-anchor": "end" }, level));
    }
    for (const day of [1, 5, 10, 15, 20, 25, daysInMonth]) {
      chart.append(svg("text", { x: x(day), y: 157, "text-anchor": "middle" }, day));
    }
    for (const [index, entry] of records.entries()) {
      const day = Number(entry.entry_date.slice(-2));
      const previous = records[index - 1];
      if (previous?.entry_date === daysBefore(entry.entry_date, 1)) {
        chart.append(svg("line", {
          x1: x(day - 1), y1: y(previous.level), x2: x(day), y2: y(entry.level), class: "chart-line",
        }));
      }
      const point = svg("circle", { cx: x(day), cy: y(entry.level), r: 4.5, class: "chart-point" });
      point.append(svg("title", {}, "Día " + day + " · Nivel " + entry.level));
      chart.append(point);
    }
  }

  function drawPeriods(blocks) {
    const chart = byId("monthlyPeriods");
    chart.setAttribute("viewBox", "0 0 410 " + (blocks.length * 24 + 25));
    chart.setAttribute("aria-label", blocks.map(({ label, average, rows }) =>
      label + ": " + (rows.length ? reportNumber.format(average) + " sobre 5" : "sin registros")).join(". "));
    const x = (level) => 64 + 258 * (level - 1) / 4;
    for (const [index, { label, average, rows }] of blocks.entries()) {
      const y = 12 + index * 24;
      chart.append(svg("text", { x: 0, y: y + 5 }, label),
        svg("line", { x1: x(1), x2: x(5), y1: y, y2: y, class: "gridline" }),
        svg("text", { x: 403, y: y + 5, "text-anchor": "end" },
          rows.length ? reportNumber.format(average) + " (" + rows.length + ")" : "—"));
      if (rows.length) chart.append(svg("circle", { cx: x(average), cy: y, r: 5, class: "chart-point" }));
    }
    for (let level = 1; level <= maxLevel; level++) {
      chart.append(svg("text", { x: x(level), y: blocks.length * 24 + 14, "text-anchor": "middle" }, level));
    }
  }

  function drawDistribution(counts) {
    const chart = byId("monthlyBars");
    chart.setAttribute("aria-label", "Días por nivel. " + counts.map((count, index) =>
      "Nivel " + (index + 1) + ", " + count + (count === 1 ? " día" : " días")).join(". "));
    const max = Math.max(...counts);
    for (const [index, count] of counts.entries()) {
      const y = 5 + index * 25;
      chart.append(
        svg("text", { x: 0, y: y + 13 }, (index + 1) + " · " + anxietyLevels[index].name),
        svg("rect", { x: 125, y, width: 250, height: 15, rx: 2, class: "monthly-track" }),
        svg("rect", { x: 125, y, width: 250 * count / max, height: 15, rx: 2, class: "monthly-bar" }),
        svg("text", { x: 403, y: y + 13, "text-anchor": "end" }, count),
      );
    }
  }

  byId("monthForm").addEventListener("submit", loadMonth);
  monthPicker.addEventListener("change", clearReport);
  yearPicker.addEventListener("input", clearReport);
  byId("monthlyPdf").addEventListener("click", () => {
    if (!preparedMonth || results.hidden || profile?.role !== "therapist") return;
    const previousTitle = document.title;
    window.addEventListener("afterprint", () => {
      document.body.classList.remove("printing-monthly");
      document.title = previousTitle;
    }, { once: true });
    document.title = "Bienestar - Informe de ansiedad - " + preparedMonth;
    document.body.classList.add("printing-monthly");
    window.print();
  });
  return { setPatient };
}

const reportNumber = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const reportPercent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 });
const reportList = new Intl.ListFormat("es-ES");
const getDay = ({ entry_date }) => Number(entry_date.slice(-2));
const anxietyContexts = [
  ["indecisión o incertidumbre", /\b(?:voy o no|ir o no|no s[eé] si ir|no s[eé] qu[eé] hacer|no sab[ií]a si|incertidumbre|indecisi[oó]n)\b/i,
    "¿La ansiedad subió mientras tenía que decidir? ¿Qué pasó después de decidir, posponer o seguir adelante?"],
  ["presión de tiempo", /\b(?:no (?:me )?(?:da|daba) tiempo|sin tiempo|muchas prisas|con prisa|voy tarde|llego tarde|llegaba tarde|contrarreloj)\b/i,
    "¿Qué diferencia hubo entre las situaciones de presión de tiempo que resultaron más llevaderas y las que interfirieron en lo que quería hacer?"],
  ["preocupación anticipada", /\b(?:me preocupa(?:ba)? que|miedo a que|me agobia pensar|pensando en lo que (?:va|iba) a pasar|anticipaci[oó]n)\b/i,
    "¿Qué esperaba que ocurriera y qué ocurrió finalmente? ¿Cambió la ansiedad al enfrentarse a la situación?"],
  ["descanso o sueño", /\b(?:dorm[ií] mal|dorm[ií] poco|no (?:pude|pod[ií]a) dormir|insomnio|sin dormir|me despert[eé] varias veces)\b/i,
    "¿La ansiedad apareció antes de dormir mal o a lo largo del día siguiente?"],
  ["trabajo o estudios", /\b(?:trabajo|reuni[oó]n|examen|entrega|clase|jornada laboral|turno)\b/i,
    "¿Qué aspecto de esa situación coincidió con el cambio de intensidad y qué pudo hacer a pesar del malestar?"],
  ["recursos para afrontar la situación", /\b(?:me (?:ayud[oó]|tranquiliz[oó]|calm[oó])|me sent[ií] m[aá]s tranquil[oa]|me encontr[eé] mejor despu[eé]s|pude calmarme)\b/i,
    "¿Qué hizo concretamente para aliviar el malestar y pudo retomar lo que quería hacer?"],
];

function reportMean(rows) {
  return rows.reduce((sum, { level }) => sum + level, 0) / rows.length;
}

function monthBlocks(records, daysElapsed) {
  const blocks = [];
  for (let first = 1; first <= daysElapsed; first += 7) {
    const last = Math.min(daysElapsed, first + 6);
    const rows = records.filter((row) => getDay(row) >= first && getDay(row) <= last);
    blocks.push({ label: first === last ? String(first) : first + "–" + last, rows, average: reportMean(rows) });
  }
  return blocks;
}

function evaluateMonth(records, previous, counts, blocks, daysElapsed, previousLabel, previousDays) {
  const total = records.length;
  if (!total) return {
    Global: "No hay registros en el periodo elegido. Con la información disponible no se puede valorar este mes.",
    Daily: "", Blocks: "", Levels: "", Patterns: "",
  };

  const average = reportMean(records);
  const highs = records.filter(({ level }) => level >= 4);
  const lows = counts[0] + counts[1];
  const base = "Se registraron " + total + " de " + daysElapsed + " días, con una media de "
    + reportNumber.format(average) + " sobre 5.";
  let comparison = "";
  if (previous.length) {
    const preceding = reportMean(previous);
    const delta = average - preceding;
    comparison = " En " + previousLabel + " la media fue de " + reportNumber.format(preceding)
      + " (" + previous.length + " de " + previousDays + " días).";
    if (total >= 3 && previous.length >= 3 && Math.abs(delta) >= 0.1) {
      comparison += " En los días registrados, la media " + (delta < 0 ? "bajó" : "subió") + " "
        + reportNumber.format(Math.abs(delta)) + " puntos respecto al mes anterior.";
    }
  }
  const sparseCurrent = total < 3 || total / daysElapsed < 0.5;
  const sparsePrevious = previous.length > 0 && previous.length / previousDays < 0.5;
  let coverage = sparseCurrent ? " La escasez de registros limita la valoración de este mes." : "";
  if (sparsePrevious) coverage += " La comparación debe leerse con cautela por la cobertura parcial de " + previousLabel + ".";
  const lowPattern = lows / total > 0.5
    ? (highs.length ? " Predominaron los niveles bajos, aunque también se registraron días de mayor intensidad."
      : " Predominaron los niveles bajos.") : "";
  const global = base + comparison + (total >= 3 ? lowPattern : "") + coverage;

  const peak = Math.max(...records.map(({ level }) => level));
  const lowsAfter = records.findIndex(({ level }, index) =>
    level <= 2 && index > 0 && records.slice(Math.max(index - 3, 0), index).some((entry) =>
      entry.level >= 4 && Date.parse(records[index].entry_date) - Date.parse(entry.entry_date) <= 3 * dayLength));
  const peakDays = records.filter(({ level }) => level === peak).map(getDay);
  let daily = "El máximo registrado fue de " + peak + " sobre 5";
  daily += peakDays.length <= 5
    ? (peakDays.length === 1 ? " el día " : " los días ") + reportList.format(peakDays.map(String)) + "."
    : " y se repitió en " + peakDays.length + " días.";
  if (lowsAfter > 0) {
    const recovery = records[lowsAfter];
    const first = records.findIndex((row, index) => index < lowsAfter && row.level >= 4
      && Date.parse(recovery.entry_date) - Date.parse(row.entry_date) <= 3 * dayLength);
    const sequence = records.slice(first, lowsAfter + 1);
    daily += " Se observa un descenso en los registros de los días "
      + reportList.format(sequence.map((row) => String(getDay(row)))) + " ("
      + sequence.map(({ level }) => level).join(" → ") + ").";
  } else if (highs.length) {
    daily += " En los registros disponibles no consta un nivel de 1 o 2 en los tres días posteriores a un valor de 4 o 5.";
  }

  const supported = blocks.filter(({ rows }) => rows.length >= 2);
  let evolution = "La cobertura por tramos es insuficiente para comparar su evolución.";
  if (supported.length >= 2) {
    const strongest = supported.reduce((best, block) => block.average > best.average ? block : best);
    const weakest = supported.reduce((best, block) => block.average < best.average ? block : best);
    evolution = strongest === weakest
      ? "Los tramos con al menos dos registros tuvieron la misma media (" + reportNumber.format(strongest.average) + ")."
      : "La media más alta se registró entre los días " + strongest.label + " ("
        + reportNumber.format(strongest.average) + "), y la más baja entre los días " + weakest.label
        + " (" + reportNumber.format(weakest.average) + "). Se han comparado los tramos con al menos dos registros.";
  }
  const distribution = "Los niveles 1 y 2 se anotaron en " + lows + " de " + total + " días registrados ("
    + reportPercent.format(lows / total) + "). Hubo " + highs.length + " días con nivel 4 o 5. "
    + (counts[4] ? "El nivel 5 se anotó " + (counts[4] === 1 ? "una vez." : counts[4] + " veces.")
      : "No se anotó ningún nivel 5.");

  const annotated = records.filter(({ note }) => note?.trim());
  const contexts = anxietyContexts.flatMap(([label, words, question]) => {
    const matches = annotated.filter(({ note }) => words.test(note));
    if (!matches.length) return [];
    return [{ label, question, matches, high: matches.filter(({ level }) => level >= 4).length }];
  }).sort((a, b) => b.high - a.high || b.matches.length - a.matches.length).slice(0, 3);

  let patterns = "Sin anotaciones resulta difícil saber qué precedió a los cambios o cómo afectaron a la vida diaria.";
  if (contexts.length) {
    const [main, ...others] = contexts;
    const evidence = contexts.map(({ label, matches }) => {
      const dates = matches.slice(0, 4).map((row) => getDay(row) + " (nivel " + row.level + ")");
      return label + " " + (dates.length === 1 ? "el día " : "los días ") + reportList.format(dates)
        + (matches.length > dates.length ? ", entre otros" : "");
    });
    patterns = "En las notas aparecen referencias a " + reportList.format(evidence) + ".";
    if (main.high && main.matches.some(({ level }) => level <= 2)) {
      patterns += " La mención a " + main.label + " aparece tanto en días de ansiedad alta como baja. "
        + "Conviene explorar qué cambió entre esas situaciones antes de atribuirle los picos.";
    } else if (main.high) {
      patterns += " La coincidencia con " + (main.high === 1 ? "un día de ansiedad alta" : "días de ansiedad alta")
        + " hace de " + main.label + " un tema para explorar en sesión.";
    }
    const priority = others.find(({ high, matches }) => high && matches.length > 1) ?? main;
    patterns += "\n\n" + priority.question;
  } else if (annotated.length) {
    patterns = "Las notas aportan contexto, pero su contenido no permite proponer un patrón concreto sin revisarlo con la persona.";
  }
  if (!contexts.length) {
    patterns += "\n\nEn la próxima sesión conviene revisar qué ocurrió antes del momento de mayor malestar, "
      + "cuánto duró y si la persona pudo continuar la actividad, la pospuso o dejó de hacerla.";
  }
  return { Global: global, Daily: daily, Blocks: evolution, Levels: distribution, Patterns: patterns };
}

if (portalRole === "therapist") window.monthlyReport = createMonthlyReport();
