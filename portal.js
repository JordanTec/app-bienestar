"use strict";

const portalRole = document.body.dataset.portal;
const patient = portalRole === "patient";
document.body.insertAdjacentHTML("afterbegin", `
  <header class="top">
    <div class="wrap top-inner">
      <div class="brand"><span class="mark" aria-hidden="true">✦</span> Bienestar</div>
      <span id="roleLabel" class="role" hidden></span>
      <button id="logout" type="button" class="subtle" hidden>Cerrar sesión</button>
    </div>
  </header>
  <main class="wrap">
    <p id="status" role="status" aria-live="polite"></p>
    <section id="welcome" class="welcome card">
      <p class="eyebrow">Acceso de ${patient ? "paciente" : "terapeuta"}</p>
      <h1>${patient ? "Mi diario de ansiedad" : "Panel de seguimiento"}</h1>
      <p>${patient ? "Registra cómo te sientes y consulta tu evolución cuando quieras." : "Consulta el historial y la evolución de tus pacientes asignados."}</p>
      <form id="loginForm" hidden>
        <label for="email">Correo electrónico</label>
        <input id="email" type="email" autocomplete="username" required>
        <label for="password">Contraseña</label>
        <input id="password" type="password" autocomplete="current-password" required>
        <button class="primary" type="submit">Entrar</button>
      </form>
      <div id="demoOptions" hidden>
        <p>Demostración con datos ficticios. Usa solo anotaciones de prueba.</p>
        <div class="actions">
          <button class="primary" id="demoEnter" type="button">Probar como ${patient ? "paciente" : "terapeuta"}</button>
        </div>
      </div>
    </section>
    <section id="dashboard" hidden>
      <div class="intro">
        <p id="greeting" class="eyebrow"></p>
        <h1 id="pageTitle"></h1>
        <p id="pageSubtitle"></p>
        <div id="patientChooser" hidden>
          <label for="patients">Paciente</label>
          <select id="patients"></select>
        </div>
      </div>
      <section id="entryCard" class="card journal" hidden>
        <h2>Registro diario</h2>
        <form id="entryForm">
          <label for="day">Fecha</label>
          <input id="day" type="date" min="1900-01-01" required>
          <fieldset>
            <legend>Nivel de ansiedad</legend>
            <div id="levels" class="levels"></div>
          </fieldset>
          <label for="note">Anotación <small>(opcional)</small></label>
          <textarea id="note" rows="4" maxlength="4000" placeholder="¿Qué pasó ese día? ¿Qué te ayudó?"></textarea>
          <button type="submit" class="primary">Guardar registro</button>
          <span id="saveStatus" role="status" aria-live="polite"></span>
        </form>
      </section>
      <div id="reportActions" class="report-actions" hidden>
        <button id="reportButton" type="button" aria-expanded="false" aria-controls="report">Ver informe</button>
      </div>
      <div id="report" hidden>
        <section class="card evolution">
          <div class="section-head">
            <h2>Evolución</h2>
            <div class="periods" aria-label="Periodo del gráfico">
              <button data-period="7" type="button" aria-pressed="false">7 días</button>
              <button data-period="30" type="button" aria-pressed="true">30 días</button>
              <button data-period="90" type="button" aria-pressed="false">90 días</button>
            </div>
          </div>
          <p id="chartSummary" class="chart-summary"></p>
          <svg id="chart" viewBox="0 0 640 220" role="img" aria-labelledby="chartSummary"></svg>
        </section>
        <section class="card history">
          <h2>Historial de registros</h2>
          <div id="history"></div>
          <button id="older" type="button" hidden>Ver registros anteriores</button>
        </section>
      </div>
    </section>
  </main>
`);
