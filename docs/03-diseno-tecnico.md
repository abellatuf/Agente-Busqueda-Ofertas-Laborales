# 03 · Diseño técnico (MVP)

_Estado: aprobado — 2026-11-25_

## Principios

1. **El código determinístico filtra; el LLM interpreta.** Los criterios duros (remoto, elegibilidad, exclusiones) son reglas en código, baratas y auditables. El LLM solo evalúa lo que necesita juicio: cultura de producto, ajuste con el CV, "PO de nombre, Project Manager de hecho". Mismo principio que [AgenteKPIs](https://github.com/abellatuf/AgenteKPIs).
2. **Humano en el loop.** El agente recomienda; nunca aplica.
3. **Push, no pull.** Con 1–2 h/semana, el usuario no debería tener que ir a revisar nada: las ofertas le llegan por email.
4. **Gratis y legal.** Solo APIs, RSS y emails propios. Nada de scraping de LinkedIn. Costo total: $0 (capa gratuita de Gemini).

## Fuentes (validadas el 2026-11-25)

| Fuente | Acceso | Resultado de la prueba | Notas / términos |
|---|---|---|---|
| **LinkedIn** | Alertas de empleo que llegan a Gmail → Gmail API | — | Ver sección LinkedIn. |
| **Himalayas** | API JSON (`/jobs/api/search?q=...&country=AR`) | ✅ **159 ofertas de producto elegibles desde Argentina** | Trae `locationRestrictions` y `seniority` estructurados → filtro duro casi gratis. |
| **Get on Board** | API JSON (`/api/v0/search/jobs`) | ✅ Responde | Foco LATAM. Categoría relevante: `innovation-agile`. |
| **Remotive** | API JSON (`?category=product`) | ✅ 15 ofertas de producto (6 "Worldwide", 2 incluyen LATAM) | Uso personal OK; prohibido redistribuir. Linkear a la oferta original. |
| **We Work Remotely** | RSS categoría Product | ✅ Responde | Mayormente EE.UU.; filtrar por región. |
| **Remote OK** | API JSON | ✅ Responde | Exige mencionar y linkear a Remote OK. |
| **Working Nomads** | API JSON | ✅ Responde | Mezcla de categorías; filtrar por título. |

> Dato que confirma el hallazgo 3 del problema: solo Himalayas ya muestra **159 ofertas de producto remotas contratables desde Argentina**.

### LinkedIn (vía alertas por email)

- El usuario configura alertas en LinkedIn con los filtros nativos (ver [04-setup.md](04-setup.md)). LinkedIn ya hace un primer filtro.
- El agente lee esos emails con la **Gmail API** (solo lectura, filtrando por remitente de alertas de LinkedIn) y extrae título, empresa, ubicación y link.
- **Limitación:** los emails de alerta no traen la descripción completa, y abrir automáticamente la página de LinkedIn sería scraping. Por eso estas ofertas reciben un **puntaje preliminar** y se marcan como "🔎 revisar descripción".

## Arquitectura

```
            GitHub Actions (cron diario)
                       │
   ┌───────────────────┴────────────────────┐
   │ 1. Collectors (uno por fuente,          │
   │    incluido Gmail/LinkedIn)             │
   │    → esquema común `Job`                │
   │ 2. Dedupe + descarta ya vistas          │
   │    (data/seen.json)                     │
   │ 3. Filtros duros (código)               │
   │ 4. Scoring LLM (solo sobrevivientes)    │
   │ 5. Guarda resultados (data/jobs.json)   │
   │ 6. Envía email si corresponde           │
   └───────────────────────────────────────┘
                       │
               Gmail API (envía a sí mismo)
```

El estado (`data/seen.json`, `data/jobs.json`) se guarda en el propio repo (privado): la Action hace commit al final de cada corrida. No hace falta base de datos.

### Esquema `Job` normalizado

```ts
interface Job {
  id: string;              // hash(empresa + título normalizados) → dedupe entre fuentes
  source: string;          // linkedin | himalayas | getonbrd | remotive | ...
  url: string;
  title: string;
  company: string;
  description?: string;    // vacío en LinkedIn
  locationRestrictions: string[]; // [] = sin restricción
  seniority?: string;
  salary?: { min?: number; max?: number; currency?: string; period?: string };
  publishedAt: string;
}
```

### Salida del scoring (JSON estructurado)

```ts
interface JobScore {
  score: number;                  // 0–100
  preliminary: boolean;           // true si no hubo descripción (LinkedIn)
  roleType: "product" | "project" | "mixed";  // detector PO-de-nombre
  productCultureSignals: string[];
  redFlags: string[];             // "pide 10+ años", "Gantt/PMP", ...
  seniorityFit: "under" | "fit" | "over";
  whyApply: string;               // 1–2 líneas conectadas con el CV
}
```

El perfil (versión en texto del CV, **sin datos de contacto**, en `config/perfil.md`) y los criterios de [02-criterios-de-busqueda.md](02-criterios-de-busqueda.md) se pasan como contexto fijo en cada llamada.

## Salida: email

| Envío | Cuándo | Contenido |
|---|---|---|
| **Resumen semanal** | Lunes a la mañana | Top 10 de la semana con score ≥ 70, ordenado por score |
| **Alerta inmediata** | El día que aparece una oferta con score ≥ 90 | Solo esa oferta. Aplicar temprano aumenta las chances. |

Si no hay nada que valga la pena, **no se envía nada**.

```
[87] Senior Product Manager — Empresa X · Remote LATAM · Himalayas
✅ Fintech/pagos · ✅ Discovery y OKRs · ✅ AI
⚠️ Salario no publicado
Por qué aplicar: <1–2 líneas conectadas con el CV>
→ Ver oferta
```

**Por qué email y no Notion:** llega solo (push), es gratis y reutiliza la conexión a Gmail que ya hace falta para LinkedIn. **Qué se pierde:** el seguimiento del embudo; queda en el [backlog](backlog-futuro.md).

## Stack

| Pieza | Elección | Costo |
|---|---|---|
| Lenguaje | TypeScript (Node 24), mismo stack que AgenteKPIs | — |
| Ejecución | GitHub Actions, cron diario | Gratis (minutos incluidos para repos privados) |
| Email (leer y enviar) | Gmail API | Gratis |
| LLM | **Gemini, capa gratuita** (`gemini-3.6-flash`, el mismo que AgenteKPIs). Proveedor configurable. | Gratis |
| Estado | Archivos JSON en el repo | Gratis |
| Secretos | GitHub Actions secrets | `GEMINI_API_KEY`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` |

### Consideraciones de la capa gratuita de Gemini

- **Límites de uso:** el código procesa en lotes con pausas y reintentos ante errores de cuota. Si un día no alcanza la cuota, las ofertas pendientes quedan para la corrida siguiente (no se pierden).
- **Privacidad:** en la capa gratuita Google puede usar el contenido para mejorar sus productos → se envía el perfil sin datos de contacto.

Setup paso a paso: [04-setup.md](04-setup.md).

## Evaluación

- **Set de prueba** con ~20 ofertas reales etiquetadas a mano (aplicaría / no aplicaría / es project), incluyendo la oferta rechazada como caso testigo.
- Métrica: coincidencia del agente con el etiquetado manual, y **cero falsos negativos** en las que sí aplicarías.

## Plan de entrega

| Iteración | Alcance | Valor |
|---|---|---|
| **0** | Collectors de Himalayas y LinkedIn (Gmail) + filtros duros → lista en consola | Validar volumen real sin LLM |
| **1** | Scoring con Gemini + set de evaluación | Validar calidad del juicio |
| **2** | Email (resumen semanal + alerta inmediata) + cron en GitHub Actions | Primer uso real |
| **3** | Resto de fuentes (Get on Board, Remotive, WWR, Remote OK, Working Nomads) | Más cobertura |

## Decisiones

- [x] Salida por email (push), no Notion.
- [x] LinkedIn incluido desde la iteración 0.
- [x] LLM: Gemini, capa gratuita.
- [x] Umbrales iniciales: 70 (resumen) y 90 (alerta inmediata). Se calibran con el set de evaluación.
