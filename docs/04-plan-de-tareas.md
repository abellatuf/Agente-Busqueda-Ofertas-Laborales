# Fase 4 · Plan de tareas por hitos

_Estado: ✅ Aprobada (2026-11-25)_

## Criterios del plan

- **Walking skeleton sin modelo primero** (H1–H3): se valida el volumen real de ofertas y los filtros antes de gastar cuota de Gemini.
- **Pruebas y CI desde el H0** (RNF-07, lección de rutina-app).
- **Cada hito termina en algo que se puede ver funcionando** y se aprueba antes de seguir.
- **Las cuentas y las claves son de Abel**: se cargan directo en GitHub Secrets o en el `.env` local, nunca en el chat.
- **Sin talles** (decisión de Abel): el agente es chico y de un solo usuario; el orden y el criterio de "listo" alcanzan para planificar.

## Hitos del corte 1

| Hito | Qué se construye | HU / RNF | Listo cuando… | A cargo de Abel |
|---|---|---|---|---|
| **H0** · Esqueleto y conexiones | Proyecto TypeScript, Vitest, CI en cada push, `.gitignore`, `.env.example`, `config/perfil.md` (sin contacto), `config/criterios.ts`. Script `npm run check:conexiones` que prueba IMAP (solo lectura), SMTP (email de prueba a sí mismo) y un pedido a Gemini. | HU-01, RNF-03, RNF-07 | CI en verde; llega el email de prueba; se anota en la bitácora el límite real de Gemini. | Configurar alertas de LinkedIn, cargar `GEMINI_API_KEY`, revisar `perfil.md`. |
| **H1** · Himalayas | Esquema `Job`, collector de Himalayas, `state/store.ts`. `npm run collect` muestra las ofertas en consola. | HU-03 | Trae las ofertas de PM/PO elegibles desde Argentina; si la API falla, la corrida sigue. Tests con respuestas grabadas. | — |
| **H2** · LinkedIn | Collector IMAP: busca alertas de LinkedIn en todo el buzón, extrae título, empresa, ubicación y link; marca `preliminar`. | HU-02 | Lee las alertas reales sin marcarlas como leídas. Tests con 2–3 emails de alerta reales anonimizados. | Que ya existan emails de alerta en el buzón (1–2 días después de configurarlas). |
| **H3** · Dedupe y filtros duros | `dedupe.ts`, `hard-filters.ts` con motivo de cada descarte. `npm run collect` muestra pasan / descartadas (con motivo). | HU-05, HU-06, RNF-06 | Tests unitarios de cada regla (remoto, elegibilidad, zona horaria, exclusiones). **Cierra el walking skeleton sin modelo.** | Revisar la lista y marcar descartes injustos. |
| **H4** · Set de evaluación | `evals/dataset.json` con ~20 ofertas reales tomadas de la salida de H3, más el **caso testigo reconstruido**. | HU-12 (CA1) | Dataset completo y etiquetado, con al menos 3 ofertas etiquetadas `project`. | **Etiquetar** cada oferta (aplicaría / no aplicaría / es project) y **reconstruir el caso testigo** (ver abajo). |
| **H5** · Scoring | Capa de modelos (Gemini → GitHub Models → Groq, con cadena de respaldo), prompt con perfil y reglas, lotes de hasta 10, cola, presupuesto diario, validación del JSON. `npm run eval`. | HU-07, HU-08, HU-12 (CA2–CA3), RNF-02 | `npm run eval`: cero falsos negativos y todas las etiquetadas `project` clasificadas como `project`. Consumo por corrida dentro del presupuesto. | Revisar los "por qué aplicar" de una muestra. |
| **H6** · Emails | Plantillas de resumen semanal, alerta inmediata y error; SMTP con destinatario fijo. `npm run digest -- --preview` genera el HTML sin enviar. | HU-09, HU-10 | Llegan un resumen y una alerta de prueba con datos reales; se leen en ≤ 15 min. | Dar el visto bueno al formato. |
| **H7** · Puesta en marcha | Workflow de GitHub Actions: cron diario 8:00 AR (11:00 UTC), commit del estado, email de error si la corrida falla, ejecución manual (`workflow_dispatch`). | HU-11, RNF-05 | 3 corridas seguidas sin intervención; un fallo forzado genera el email de error. | — |
| **H8** · Validación | Dos semanas de uso real. Calibración de umbrales y reglas con lo que Abel descarta. Línea base de las métricas de éxito. | Métricas de la Fase 2 | Abel usa los emails para aplicar; se registran los ajustes en la bitácora. | Usar el agente y contar qué sirvió y qué no. |

## Caso testigo reconstruido (H4)

No se guardó el texto de la oferta rechazada. Se reemplaza por:

1. **Reconstrucción guiada:** el asistente le hace a Abel unas preguntas cortas (qué decía la oferta, qué se dijo en las entrevistas, qué respondieron cuando preguntó por discovery) y arma una oferta de ejemplo con ese contenido. Queda marcada como **reconstruida** en el dataset.
2. **Ofertas reales "project":** de la salida de H3, Abel etiqueta como `project` las que le parezcan roles de gestión de proyectos con nombre de producto. Mínimo 3.

> **Límite conocido:** en el caso real, Abel descubrió que era un rol de proyecto **en la segunda entrevista**, no leyendo la oferta. El detector solo puede ver lo que dice el texto: va a marcar las señales visibles, pero algunas ofertas van a parecer de producto y no serlo. Para eso están las preguntas de entrevista del [backlog](backlog-futuro.md).

## Dependencias y camino crítico

```
H0 ─┬─ H1 ─┐
    │       ├─ H3 ─ H4 ─ H5 ─ H6 ─ H9 ─ H7 ─ H8
    └─ H2 ─┘
         ▲
   alertas de LinkedIn configuradas (Abel, en H0)
```

**Configurar las alertas de LinkedIn** es lo más urgente: H2 necesita emails reales y tardan 1–2 días en llegar. Mientras tanto se avanza con H0 y H1.

## Corte 2 (después de H8, salvo el H9 y el H10)

| Hito | Qué | HU |
|---|---|---|
| H9 _(adelantado: va después del H6 y **antes del H7**, decisión de Abel del 2026-12-02)_ | Get on Board, Remotive, We Work Remotely, Remote OK, Working Nomads | HU-04 |
| H10 _(adelantado: se construye durante las corridas del H7 y entra al principio del H8, decisión de Abel del 2026-12-04)_ | Seguimiento del embudo, respondiendo los emails del agente (diseño en la Fase 3) | HU-13 |
