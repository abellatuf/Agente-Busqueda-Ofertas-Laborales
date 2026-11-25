# 01 · Definición del problema

_Última actualización: 2026-11-25_

## Hipótesis inicial

> "Abel es un especialista en producto que no logra conseguir posiciones que se ajusten a sus necesidades."

Propuesta de solución inicial: un agente que busque ofertas en LinkedIn. Antes de construirlo, se validó **en qué etapa del embudo** está realmente el problema, porque un agente de búsqueda solo resuelve la parte superior.

## Datos (últimos ~2 meses de búsqueda activa)

| Etapa | Cantidad | Tasa |
|---|---|---|
| Aplicaciones | 30+ | — |
| Primera entrevista | 5 | ~15% (benchmark en frío: 2–10%) |
| Quedó en RR.HH. | 1 | |
| Quedó en técnica / caso | 3 | **60% de las entrevistas** |
| Oferta | 1 (rechazada) | |

**Contexto**
- Vive en Tandil (no en CABA) → necesita **remoto**.
- Tiene trabajo actual → dispone de **1–2 h/semana** para la búsqueda.
- Canal: solo LinkedIn (Easy Apply, web de la empresa, referidos, recruiters).
- Recruiters lo contactan poco.
- Motivos más frecuentes de descarte de ofertas: **híbridas/presenciales** y roles de **Project Manager**.
- Feedback recibido: mayormente genérico ("buscamos más senior", "más técnico", "mejor comunicación en inglés").

## Hallazgos

1. **La parte alta del embudo funciona.** ~15% de respuesta en frío es bueno: el perfil pasa el primer filtro.
2. **El cuello de botella es el tiempo, no la ausencia total de ofertas.** Con 1–2 h/semana, el tiempo se va en filtrar ofertas que no encajan → ~15 aplicaciones/mes.
3. **El alcance geográfico estaba autolimitado.** Con inglés C1 (procesos completos hechos en inglés), el remoto internacional para LATAM está disponible y multiplica el universo de ofertas.
4. **El título del rol no sirve como filtro.** La oferta rechazada era "PO" de nombre, pero en la práctica era un rol de Project Manager sin cultura de producto (sin discovery, sin identificación de problemas). PO / PM / PA son el mismo rol con distinto nombre según la metodología (ej.: en Scrum siempre es PO); lo que importa es **el contenido del rol y la cultura de producto**.
5. **"Más senior" no cuadra con 6+ años y con un perfil técnico fuerte** (construye agentes multi-agente en TypeScript, APIs, SQL). Hipótesis: es un problema de **calibración de roles** (a qué se aplica) y de **posicionamiento** (cómo se presenta el perfil), no de experiencia real. Ver observaciones del CV en [backlog-futuro.md](backlog-futuro.md).
6. **El mayor drop-off del embudo es la etapa técnica/caso (3 de 5).** Un agente de búsqueda no lo resuelve → **Problema B**, fuera de alcance de este proyecto.

## Problema redefinido

> **Abel, PM/PO senior (6+ años, perfil técnico y de Applied AI) con trabajo actual, tiene solo 1–2 h/semana para buscar empleo. Ese tiempo se consume filtrando ofertas que no encajan —no remotas, o roles de "Producto" que en realidad son de gestión de proyectos— dentro de una sola fuente (LinkedIn) y con un alcance geográfico autolimitado (Argentina). Por eso aplica poco y, a veces, a roles mal calibrados.**

## Solución propuesta (MVP)

Un agente que:
1. **Reúne** ofertas de varias fuentes (alertas de LinkedIn por email + portales remotos con API/RSS).
2. **Filtra** por criterios duros: 100% remoto, contratable desde Argentina/LATAM, rol de producto real.
3. **Puntúa** cada oferta (0–100) contra el CV y los criterios, con una explicación corta y alertas (ej.: "PO de nombre, Project Manager de hecho").
4. **Entrega** un resumen periódico con las 5–10 mejores.

Detalle en [02-criterios-de-busqueda.md](02-criterios-de-busqueda.md).

## Métricas de éxito (8 semanas)

| Métrica | Hoy | Objetivo |
|---|---|---|
| Tiempo semanal dedicado a filtrar | mayor parte de 1–2 h | ≤ 15 min |
| Aplicaciones / mes | ~15 | ~30, todas con puntaje ≥ umbral |
| Entrevistas / mes | ~2,5 | ≥ 4 |
| Ofertas descartadas después de la entrevista por "no es un rol de producto" | 1 de 1 | 0 |

## Fuera de alcance

- **Problema B — conversión en entrevistas técnicas/caso.** Candidato a un agente de entrenamiento de entrevistas (proyecto aparte).
- Aplicar automáticamente a ofertas. El agente recomienda; la decisión y la aplicación son humanas.
- Scraping de LinkedIn (viola sus términos y pone en riesgo la cuenta).
