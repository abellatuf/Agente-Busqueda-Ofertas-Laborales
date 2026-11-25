# 03 · Diseño técnico (MVP)

_Estado: propuesta para aprobar — 2026-11-25_

## Principios

1. **El código determinístico filtra; el LLM interpreta.** Los criterios duros (remoto, elegibilidad, exclusiones) son reglas en código, baratas y auditables. El LLM solo evalúa lo que necesita juicio: cultura de producto, ajuste con el CV, "PO de nombre, Project Manager de hecho". Es el mismo principio que en [AgenteKPIs](https://github.com/abellatuf/AgenteKPIs).
2. **Humano en el loop.** El agente recomienda; nunca aplica.
3. **Fuentes legales.** Solo APIs y RSS públicos, respetando sus términos. Nada de scraping de LinkedIn.
4. **Medible desde el día 1.** La salida sirve también para medir las métricas de éxito de [01-problema.md](01-problema.md).

## Fuentes (validadas el 2026-11-25)

Se probaron los endpoints reales:

| Fuente | Acceso | Resultado de la prueba | Notas / términos |
|---|---|---|---|
| **Himalayas** | API JSON (`/jobs/api/search?q=...&country=AR`) | ✅ **159 ofertas de producto elegibles desde Argentina** | Trae `locationRestrictions` y `seniority` estructurados → filtro duro casi gratis. **Fuente principal.** |
| **Get on Board** | API JSON (`/api/v0/search/jobs`) | ✅ Responde | Foco LATAM. Categoría relevante: `innovation-agile`. |
| **Remotive** | API JSON (`?category=product`) | ✅ 15 ofertas de producto (6 "Worldwide", 2 incluyen LATAM) | Uso personal OK; prohibido redistribuir. Linkear a la oferta original. |
| **We Work Remotely** | RSS categoría Product | ✅ Responde | Mayormente EE.UU.; filtrar por región. |
| **Remote OK** | API JSON | ✅ Responde | Exige mencionar y linkear a Remote OK. |
| **Working Nomads** | API JSON | ✅ Responde | Mezcla de categorías; filtrar por título. |
| LinkedIn | Alertas por email (Gmail API) | ⏳ Fase 2 | Requiere OAuth de Gmail. Mientras tanto, LinkedIn se sigue mirando a mano. |

> Dato que confirma el hallazgo 3 del problema: solo Himalayas ya muestra **159 ofertas de producto remotas contratables desde Argentina**. El universo no es tan chico como se veía desde LinkedIn.

## Arquitectura

```
          GitHub Actions (cron diario)
                     │
   ┌─────────────────┴──────────────────┐
   │ 1. Collectors (uno por fuente)        │
   │    → esquema común `Job`              │
   │ 2. Dedupe (empresa + título normaliz.)│
   │    + descarta ya vistas (estado)      │
   │ 3. Filtros duros (código)             │
   │    remoto · elegible AR/LATAM ·       │
   │    familia de rol · exclusiones       │
   │ 4. Scoring LLM (solo sobrevivientes)  │
   │    salida estructurada (JSON schema)  │
   │ 5. Publicación                        │
   └──────────────────┬──────────────────┘
                      │
      Base de Notion "Ofertas" (pipeline)
      + resumen semanal con el top 5–10
```

### Esquema `Job` normalizado

```ts
interface Job {
  id: string;              // hash(fuente + url)
  source: string;          // himalayas | getonbrd | remotive | ...
  url: string;
  title: string;
  company: string;
  description: string;     // texto plano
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
  roleType: "product" | "project" | "mixed";  // detector PO-de-nombre
  productCultureSignals: string[];
  redFlags: string[];             // "pide 10+ años", "Gantt/PMP", ...
  seniorityFit: "under" | "fit" | "over";
  whyApply: string;               // 1–2 líneas conectadas con el CV
}
```

El CV y los criterios de [02-criterios-de-busqueda.md](02-criterios-de-busqueda.md) se pasan como contexto fijo (cacheable) en cada llamada.

### Estado

El estado ("ya vista") vive en la propia base de Notion: el agente consulta si el `id` existe antes de crear la fila. No hace falta otra base de datos.

## Salida: base de Notion "Ofertas"

| Columna | Uso |
|---|---|
| Oferta, Empresa, Link, Fuente | Datos |
| Score, Tipo de rol, Red flags, Por qué aplicar | Resultado del agente |
| **Estado**: Nueva → Aplicada → Entrevista RR.HH. → Técnica → Final → Oferta / Descartada | Pipeline manual |
| Motivo de descarte | Feedback para ajustar el scoring |

Por qué Notion y no solo un email:
- La columna **Estado** convierte la lista en un tracker del embudo y permite medir las métricas de éxito sin trabajo extra.
- El **motivo de descarte** sirve para calibrar el scoring (ej.: si el agente puntúa alto ofertas que se descartan por "es project").
- Es el stack que ya se usa en AgenteKPIs.

El resumen semanal (top 5–10) se genera como vista filtrada (score ≥ umbral, Estado = Nueva).

## Stack

| Pieza | Elección | Motivo |
|---|---|---|
| Lenguaje | TypeScript (Node 24) | Mismo stack que AgenteKPIs |
| Ejecución | GitHub Actions, cron diario | Gratis, sin servidor, ya probado |
| LLM | Configurable por proveedor; por defecto Claude | Salida estructurada confiable; se puede comparar modelos como en AgenteKPIs |
| Salida | Notion API | Ver arriba |
| Secretos | GitHub Actions secrets | `ANTHROPIC_API_KEY`, `NOTION_TOKEN`, `NOTION_DATABASE_ID` |

## Evaluación

Antes de confiar en el scoring:
- **Set de prueba** con ~20 ofertas reales etiquetadas a mano (aplicaría / no aplicaría / es project), incluyendo la oferta rechazada como caso testigo.
- Métrica: coincidencia del agente con el etiquetado manual, y **cero falsos negativos** en las que sí aplicarías.

## Plan de entrega

| Iteración | Alcance | Valor |
|---|---|---|
| **0** | Collector de Himalayas + filtros duros → lista en consola | Validar volumen real sin LLM |
| **1** | Scoring LLM + set de evaluación | Validar calidad del juicio |
| **2** | Publicación en Notion + cron en GitHub Actions | Primer uso real |
| **3** | Resto de fuentes (Get on Board, Remotive, WWR, Remote OK, Working Nomads) | Más cobertura |
| **4** | Alertas de LinkedIn vía Gmail | Cobertura completa |

## Decisiones pendientes

- [ ] Confirmar Notion como salida (vs. email).
- [ ] Confirmar proveedor de LLM por defecto.
- [ ] Umbral de score para el resumen (propuesta inicial: 70).
