# 03 · Diseño técnico (MVP)

_Estado: propuesta para aprobar — 2026-11-25_

## Principios

1. **El código determinístico filtra; el LLM interpreta.** Los criterios duros (remoto, elegibilidad, exclusiones) son reglas en código, baratas y auditables. El LLM solo evalúa lo que necesita juicio: cultura de producto, ajuste con el CV, "PO de nombre, Project Manager de hecho". Mismo principio que [AgenteKPIs](https://github.com/abellatuf/AgenteKPIs).
2. **Humano en el loop.** El agente recomienda; nunca aplica.
3. **Push, no pull.** Con 1–2 h/semana, el usuario no debería tener que ir a revisar nada: las ofertas le llegan por email.
4. **Gratis y legal.** Solo APIs, RSS y emails propios. Nada de scraping de LinkedIn. Sin servicios pagos salvo el consumo del LLM.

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

- El usuario configura en LinkedIn alertas con los filtros nativos: **Remoto**, ubicación Argentina / LATAM, palabras clave (Product Manager, Product Owner, etc.). LinkedIn ya hace un primer filtro.
- El agente lee esos emails con la **Gmail API** (scope de solo lectura, filtrando por remitente de alertas de LinkedIn) y extrae título, empresa, ubicación y link.
- **Limitación:** los emails de alerta no traen la descripción completa, y abrir automáticamente la página de LinkedIn sería scraping. Por eso estas ofertas reciben un **puntaje preliminar** (basado en título, empresa y ubicación) y se marcan como "🔎 revisar descripción" en el email.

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

El perfil (versión en texto del CV, sin datos de contacto, en `config/perfil.md`) y los criterios de [02-criterios-de-busqueda.md](02-criterios-de-busqueda.md) se pasan como contexto fijo en cada llamada.

## Salida: email

**Dos tipos de envío:**

| Envío | Cuándo | Contenido |
|---|---|---|
| **Resumen semanal** | Lunes a la mañana | Top 10 de la semana con score ≥ umbral, ordenado por score |
| **Alerta inmediata** | El día que aparece una oferta con score ≥ 90 | Solo esa oferta. Las ofertas buenas se llenan rápido y aplicar temprano aumenta las chances. |

Si no hay nada que valga la pena, **no se envía nada** (sin ruido).

Formato de cada oferta en el email:

```
[87] Senior Product Manager — Empresa X · Remote LATAM · Himalayas
✅ Fintech/pagos · ✅ Discovery y OKRs · ✅ AI
⚠️ Salario no publicado
Por qué aplicar: <1–2 líneas conectadas con el CV>
→ Ver oferta
```

**Por qué email y no Notion:** el email llega solo (push) y no obliga a entrar a otra herramienta. Es gratis, y reutiliza la misma conexión a Gmail que ya hace falta para leer las alertas de LinkedIn.

**Qué se pierde:** el seguimiento del embudo (Aplicada → Entrevista → Oferta). Queda en el backlog como mejora opcional (ej.: una Google Sheet o responder el email con una etiqueta).

## Stack

| Pieza | Elección | Costo |
|---|---|---|
| Lenguaje | TypeScript (Node 24), mismo stack que AgenteKPIs | — |
| Ejecución | GitHub Actions, cron diario | Gratis (dentro de los minutos incluidos para repos privados) |
| Email (leer y enviar) | Gmail API | Gratis |
| LLM | Configurable por proveedor; por defecto Claude | Pago por uso; volumen bajo porque solo puntúa lo que pasó los filtros duros |
| Estado | Archivos JSON en el repo | Gratis |
| Secretos | GitHub Actions secrets | `ANTHROPIC_API_KEY`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` |

### Setup de Gmail (una sola vez, ~15 min)

1. Crear un proyecto en Google Cloud Console y habilitar la Gmail API.
2. Crear credenciales OAuth (tipo "Desktop app") con scopes `gmail.readonly` y `gmail.send`.
3. Pasar la app a estado **"In production"** (aunque no esté verificada). En estado "Testing", el refresh token vence a los 7 días y el agente dejaría de funcionar.
4. Correr un script local que genera el refresh token y cargarlo como secret en GitHub.

## Evaluación

Antes de confiar en el scoring:
- **Set de prueba** con ~20 ofertas reales etiquetadas a mano (aplicaría / no aplicaría / es project), incluyendo la oferta rechazada como caso testigo.
- Métrica: coincidencia del agente con el etiquetado manual, y **cero falsos negativos** en las que sí aplicarías.

## Plan de entrega

| Iteración | Alcance | Valor |
|---|---|---|
| **0** | Collectors de Himalayas y **LinkedIn (Gmail)** + filtros duros → lista en consola | Validar volumen real sin LLM |
| **1** | Scoring LLM + set de evaluación | Validar calidad del juicio |
| **2** | Email (resumen semanal + alerta inmediata) + cron en GitHub Actions | Primer uso real |
| **3** | Resto de fuentes (Get on Board, Remotive, WWR, Remote OK, Working Nomads) | Más cobertura |

## Decisiones

- [x] Salida por email (push), no Notion.
- [x] LinkedIn incluido desde la iteración 0.
- [ ] Confirmar proveedor de LLM por defecto (propuesta: Claude).
- [ ] Umbral de score para el resumen (propuesta inicial: 70; alerta inmediata: 90).
