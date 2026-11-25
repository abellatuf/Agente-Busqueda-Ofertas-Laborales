# Fase 4 · Plan de tareas por hitos

_Estado: 🟡 Borrador — 2026-11-25_

## Criterios del plan

- **Walking skeleton sin modelo primero** (H1–H3): se valida el volumen real de ofertas y los filtros antes de gastar cuota de Gemini.
- **Pruebas y CI desde el H0** (RNF-07, lección de rutina-app).
- **Cada hito termina en algo que se puede ver funcionando** y se aprueba antes de seguir.
- **Las cuentas y las claves son de Abel**: se cargan directo en GitHub Secrets o en el `.env` local, nunca en el chat.
- **Los talles los pone Abel** (S / M / L / XL). Un XL se parte (regla de Story-Map Agente).

## Hitos del corte 1

| Hito | Qué se construye | HU / RNF | Listo cuando… | A cargo de Abel | Talle |
|---|---|---|---|---|---|
| **H0** · Esqueleto y conexiones | Proyecto TypeScript, Vitest, CI en cada push, `.gitignore`, `.env.example`, `config/perfil.md` (sin contacto), `config/criterios.ts`. Script `npm run check:conexiones` que prueba IMAP (solo lectura), SMTP (email de prueba a sí mismo) y un pedido a Gemini. | HU-01, RNF-03, RNF-07 | CI en verde; llega el email de prueba; se anota en la bitácora el límite real de Gemini. | Configurar alertas de LinkedIn (para que haya emails en H2), cargar secrets, revisar `perfil.md`. | _?_ |
| **H1** · Himalayas | Esquema `Job`, collector de Himalayas, `state/store.ts`. `npm run collect` muestra las ofertas en consola. | HU-03 | Trae las ofertas de PM/PO elegibles desde Argentina; si la API falla, la corrida sigue. Tests con respuestas grabadas. | — | _?_ |
| **H2** · LinkedIn | Collector IMAP: busca alertas de LinkedIn, extrae título, empresa, ubicación y link; marca `preliminar`. | HU-02 | Lee las alertas reales sin marcarlas como leídas. Tests con 2–3 emails de alerta reales anonimizados. | Que ya existan emails de alerta en el buzón (1–2 días después de configurarlas). | _?_ |
| **H3** · Dedupe y filtros duros | `dedupe.ts`, `hard-filters.ts` con motivo de cada descarte. `npm run collect` muestra pasan / descartadas (con motivo). | HU-05, HU-06, RNF-06 | Tests unitarios de cada regla (remoto, elegibilidad, zona horaria, exclusiones). **Cierra el walking skeleton sin modelo.** | Revisar la lista y marcar descartes injustos. | _?_ |
| **H4** · Set de evaluación | `evals/dataset.json` con ~20 ofertas reales tomadas de la salida de H3, más el caso testigo. | HU-12 (CA1) | Dataset completo y etiquetado. | **Etiquetar** cada oferta (aplicaría / no aplicaría / es project) y **conseguir el texto de la oferta rechazada** (caso testigo). | _?_ |
| **H5** · Scoring | Capa de modelos (Gemini + OpenRouter), prompt con perfil y reglas, lotes de hasta 10, cola, presupuesto diario, validación del JSON. `npm run eval`. | HU-07, HU-08, HU-12 (CA2–CA3), RNF-02 | `npm run eval`: cero falsos negativos y caso testigo = `project`. Consumo por corrida dentro del presupuesto. | Revisar los "por qué aplicar" de una muestra. | _?_ |
| **H6** · Emails | Plantillas de resumen semanal, alerta inmediata y error; SMTP con destinatario fijo. `npm run digest -- --preview` genera el HTML sin enviar. | HU-09, HU-10 | Llegan un resumen y una alerta de prueba con datos reales; se leen en ≤ 15 min. | Dar el visto bueno al formato. | _?_ |
| **H7** · Puesta en marcha | Workflow de GitHub Actions: cron diario 8:00 AR (11:00 UTC), commit del estado, email de error si la corrida falla, ejecución manual (`workflow_dispatch`). | HU-11, RNF-05 | 3 corridas seguidas sin intervención; un fallo forzado genera el email de error. | — | _?_ |
| **H8** · Validación | Dos semanas de uso real. Calibración de umbrales y reglas con lo que Abel descarta. Línea base de las métricas de éxito. | Métricas de la Fase 2 | Abel usa los emails para aplicar; se registran los ajustes en la bitácora. | Usar el agente y contar qué sirvió y qué no. | _?_ |

## Dependencias y camino crítico

```
H0 ─┬─ H1 ─┐
    │       ├─ H3 ─ H4 ─ H5 ─ H6 ─ H7 ─ H8
    └─ H2 ─┘
         ▲
   alertas de LinkedIn configuradas (Abel, en H0)
```

- **Configurar las alertas de LinkedIn en H0** es lo más urgente: H2 necesita emails reales y tardan 1–2 días en llegar. Mientras tanto se avanza con H1.
- **El caso testigo** (texto de la oferta rechazada) conviene buscarlo cuanto antes; sin él no se puede validar HU-08.

## Corte 2 (después de H8)

| Hito | Qué | HU |
|---|---|---|
| H9 | Get on Board, Remotive, We Work Remotely, Remote OK, Working Nomads | HU-04 |
| H10 | Seguimiento del embudo (a diseñar) | HU-13 |

## Preguntas abiertas

- [ ] Talles de H0 a H8 (los pone Abel).
- [ ] ¿Abel tiene guardado el texto de la oferta rechazada (email, PDF o link)?
