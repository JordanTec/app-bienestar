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
        <label for="username">Nombre de usuario</label>
        <input id="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32" required>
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
    <section id="passwordSetup" class="welcome card" hidden>
      <h1>Elige tu contraseña</h1>
      <p>Para abrir tu diario, cambia la contraseña temporal.</p>
      <form id="passwordForm">
        <label for="currentPassword">Contraseña actual</label>
        <input id="currentPassword" type="password" maxlength="72" autocomplete="current-password" required>
        <label for="newPassword">Nueva contraseña</label>
        <input id="newPassword" type="password" minlength="12" maxlength="72" autocomplete="new-password" required>
        <label for="confirmPassword">Repite la contraseña</label>
        <input id="confirmPassword" type="password" minlength="12" maxlength="72" autocomplete="new-password" required>
        <button class="primary" type="submit">Guardar contraseña</button>
      </form>
    </section>
    <section id="dashboard" hidden>
      <div class="intro">
        <p id="greeting" class="eyebrow"></p>
        <h1 id="pageTitle"></h1>
        <p id="pageSubtitle"></p>

      </div>
      <section id="patientChooser" class="card journal" hidden>
        <h2>Mis pacientes</h2>
        <div class="manage-patients">
          <div>
            <label for="patients">Paciente</label>
            <select id="patients"></select>
          </div>
          <button type="button" id="deactivatePatient" hidden>Desactivar acceso</button>
        </div>
        <p id="patientStatus" role="status"></p>
        <form id="deactivateForm" hidden>
          <p>Al confirmar, el paciente perderá el acceso al diario. Su historial seguirá disponible en tu panel.</p>
          <div class="actions">
            <button type="submit">Confirmar desactivación</button>
            <button type="button" id="cancelDeactivate">Cancelar</button>
          </div>
        </form>
        <details id="addPatient">
          <summary>Dar de alta a un paciente</summary>
          <form id="addPatientForm">
            <label for="patientName">Nombre para identificar al paciente</label>
            <input id="patientName" maxlength="120" required>
            <label for="patientUsername">Nombre de usuario</label>
            <input id="patientUsername" minlength="3" maxlength="32" pattern="[A-Za-z0-9_]{3,32}" autocapitalize="none" spellcheck="false" required aria-describedby="usernameHint">
            <small id="usernameHint">De 3 a 32 letras sin tildes, números o guiones bajos.</small>
            <label for="temporaryPassword">Contraseña temporal</label>
            <input id="temporaryPassword" type="password" minlength="12" maxlength="72" autocomplete="new-password" required>
            <small>Al menos 12 caracteres. El paciente la cambiará al entrar.</small>
            <button class="primary" type="submit">Crear paciente</button>
          </form>
        </details>
      </section>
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
        <button id="reportButton" type="button" aria-expanded="false" aria-controls="report">${patient ? "Ver informe" : "Ver historial"}</button>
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
