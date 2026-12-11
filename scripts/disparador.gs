/**
 * Disparador de la corrida diaria del agente (H8, aprobado por Abel el 2026-12-11).
 * Corre en Google Apps Script, en la cuenta de Abel: el cron de GitHub Actions llegaba entre 8 y 17 horas tarde.
 * El token de GitHub vive en Propiedades del script (GITHUB_TOKEN), nunca en este código.
 * Guía: docs/guia-setup.md, paso 5.
 */

// Lanza la corrida diaria. Es lo mismo que el botón "Run workflow" de GitHub Actions.
function dispararCorrida() {
  const token = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
  if (!token) throw new Error("Falta la propiedad GITHUB_TOKEN (Configuración del proyecto → Propiedades del script).");
  const url = "https://api.github.com/repos/abellatuf/Agente-Busqueda-Ofertas-Laborales/actions/workflows/daily.yml/dispatches";
  const r = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" },
    payload: JSON.stringify({ ref: "main" }),
    muteHttpExceptions: true,
  });
  // 204 = GitHub aceptó el pedido. 401 = token vencido o revocado; 403/404 = token sin el permiso o sin este repo.
  if (r.getResponseCode() !== 204) throw new Error("GitHub respondió " + r.getResponseCode() + ": " + r.getContentText());
}

// Se corre una sola vez, a mano: borra los activadores anteriores de este proyecto y crea el diario, cerca de las 7:45 AR.
function instalar() {
  for (const t of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger("dispararCorrida").timeBased().everyDays(1).atHour(7).nearMinute(45)
    .inTimezone("America/Argentina/Buenos_Aires").create();
}
