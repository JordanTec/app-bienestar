"use strict";

if (portalRole === "therapist") window.monthlyReport = createMonthlyReport();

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
          <figure class="monthly-figure" id="monthlyTimeline">
            <h3>Evolución diaria</h3>
            <svg id="monthlyTrend" viewBox="0 0 640 164" role="img"></svg>
            <figcaption>Escala de 1 a 5. Los días sin registro se dejan en blanco.</figcaption>
          </figure>
          <figure class="monthly-figure" id="monthlyDistribution">
            <h3>Distribución por nivel</h3>
            <svg id="monthlyBars" viewBox="0 0 640 132" role="img"></svg>
          </figure>
          <section class="monthly-assessment">
            <h3>Valoración del mes</h3>
            <p id="monthlyAssessmentText"></p>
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
          <label for="monthlyAssessment">Editar valoración del mes</label>
          <textarea id="monthlyAssessment" rows="5" maxlength="1600"></textarea>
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
  const assessment = byId("monthlyAssessment");
  const assessmentText = byId("monthlyAssessmentText");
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
    for (const id of ["monthlyPatient", "monthlyTherapist", "monthlyPeriod", "monthlyIssued",
      "monthlyDays", "monthlyMean", "monthlyHigh"]) byId(id).textContent = "";
    assessment.value = "";
    assessmentText.textContent = "";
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
    const end = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    const issued = today();
    if (start > issued) {
      status.textContent = "Selecciona un mes que ya haya comenzado.";
      return;
    }
    const lastDay = daysBefore(end, 1);
    const through = issued < lastDay ? issued : lastDay;
    prepare.disabled = true;
    status.textContent = "Cargando los registros del mes…";
    try {
      const rows = demo
        ? (currentPatient.id === patientSample.id ? sampleEntries : [])
        : await rest("entries", {
          select: "entry_date,level,note",
          patient_id: "eq." + currentPatient.id,
          and: "(entry_date.gte." + start + ",entry_date.lte." + through + ")",
          order: "entry_date.asc",
        });
      if (version !== request) return;
      const records = rows.filter(({ entry_date }) => entry_date >= start && entry_date <= through)
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date));
      renderMonth(records, { start, lastDay, through, issued });
      preparedMonth = start.slice(0, 7);
      results.hidden = false;
      status.textContent = "Informe preparado. Puedes editar la valoración y guardar el PDF.";
    } catch {
      if (version === request) status.textContent = "No se pudo preparar el informe. Vuelve a intentarlo.";
    } finally {
      if (version === request) prepare.disabled = false;
    }
  }

  function renderMonth(records, { start, lastDay, through, issued }) {
    const total = records.length;
    const counts = Array(maxLevel).fill(0);
    for (const { level } of records) counts[level - 1]++;
    const high = counts.slice(3).reduce((sum, count) => sum + count, 0);
    const mean = (rows) => numberFormat.format(
      rows.reduce((sum, { level }) => sum + level, 0) / rows.length,
    );
    const average = total ? mean(records) : "—";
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
    byId("monthlyDistribution").hidden = !total;
    if (total) {
      drawTimeline(records, daysInMonth);
      drawDistribution(counts);
    }
    const highRecords = records.filter(({ level }) => level >= 4);
    const dates = highRecords.map(({ entry_date }) => Number(entry_date.slice(-2)));
    if (!total) {
      assessment.value = "No hay registros en el periodo seleccionado. La información disponible no permite valorar la evolución durante este mes.";
    } else if (total === 1) {
      assessment.value = "El único registro del periodo corresponde al día "
        + Number(records[0].entry_date.slice(-2)) + ", con una puntuación de " + records[0].level
        + " sobre 5. Con un solo registro no se puede apreciar una evolución mensual.";
    } else {
      const range = records.map(({ level }) => level);
      const min = Math.min(...range);
      const max = Math.max(...range);
      const sentence = min === max
        ? "En todos los registros se anotó un nivel de " + min + " sobre 5."
        : "Las puntuaciones oscilaron entre " + min + " y " + max + " sobre 5, con una media de " + average + ".";
      const highSentence = high === 1
        ? " El día " + dates[0] + " se registró un nivel de " + highRecords[0].level + " sobre 5."
        : high > 1 && high <= 6
          ? " Se registraron niveles de 4 o 5 los días " + new Intl.ListFormat("es-ES").format(dates.map(String)) + "."
          : "";
      const firstPart = records.filter(({ entry_date }) => Number(entry_date.slice(-2)) <= 15);
      const secondPart = records.slice(firstPart.length);
      const comparison = firstPart.length >= 3 && secondPart.length >= 3
        ? " La media de los días registrados fue de " + mean(firstPart) + " hasta el día 15 ("
          + firstPart.length + " registros) y de " + mean(secondPart) + " desde el día 16 ("
          + secondPart.length + " registros)."
        : "";
      assessment.value = "Se dispone de " + total + " registros en " + daysElapsed
        + " días del periodo. " + sentence + highSentence + comparison;
    }
    assessmentText.textContent = assessment.value;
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

  function drawDistribution(counts) {
    const chart = byId("monthlyBars");
    chart.setAttribute("aria-label", "Días por nivel. " + counts.map((count, index) =>
      "Nivel " + (index + 1) + ", " + count + (count === 1 ? " día" : " días")).join(". "));
    const max = Math.max(...counts);
    for (const [index, count] of counts.entries()) {
      const y = 5 + index * 25;
      chart.append(
        svg("text", { x: 0, y: y + 13 }, (index + 1) + " · " + anxietyLevels[index].name),
        svg("rect", { x: 130, y, width: 445, height: 15, rx: 2, class: "monthly-track" }),
        svg("rect", { x: 130, y, width: 445 * count / max, height: 15, rx: 2, class: "monthly-bar" }),
        svg("text", { x: 620, y: y + 13, "text-anchor": "end" }, count),
      );
    }
  }

  byId("monthForm").addEventListener("submit", loadMonth);
  monthPicker.addEventListener("change", clearReport);
  yearPicker.addEventListener("input", clearReport);
  assessment.addEventListener("input", () => {
    assessmentText.textContent = assessment.value.trim();
  });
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
