# Fase 1 · Definición del problema

_Estado: ✅ Aprobada (2026-11-25)_

## Hipótesis inicial

> "Abel es un especialista en producto que no logra conseguir posiciones que se ajusten a sus necesidades."

Solución candidata inicial: un agente que busque ofertas en LinkedIn. Antes de construirlo, se validó **en qué etapa del embudo** está el problema, porque un agente de búsqueda solo resuelve la parte superior.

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
2. **El cuello de botella es el tiempo.** Con 1–2 h/semana, el tiempo se va en filtrar ofertas que no encajan → ~15 aplicaciones/mes.
3. **El alcance geográfico estaba autolimitado.** Con inglés C1 (procesos completos hechos en inglés), el remoto internacional para LATAM está disponible. Validación posterior: solo Himalayas tiene 159 ofertas de producto remotas contratables desde Argentina.
4. **El título del rol no sirve como filtro.** La oferta rechazada era "PO" de nombre, pero en la práctica era un rol de Project Manager sin cultura de producto (sin discovery, sin identificación de problemas). PO / PM / PA son el mismo rol con distinto nombre según la metodología (ej.: en Scrum siempre es PO); importa **el contenido del rol y la cultura de producto**.
5. **"Más senior" no cuadra con 6+ años y un perfil técnico fuerte.** Hipótesis: es un problema de **calibración de roles** (a qué se aplica) y de **posicionamiento**, no de experiencia real.
6. **El mayor drop-off es la etapa técnica/caso (3 de 5).** Un agente de búsqueda no lo resuelve → **Problema B**, fuera de alcance (ver [backlog](backlog-futuro.md)).

## Enunciado del problema

> **Abel, PM/PO senior (6+ años, perfil técnico y de Applied AI) con trabajo actual, tiene solo 1–2 h/semana para buscar empleo. Ese tiempo se consume filtrando ofertas que no encajan —no remotas, o roles de "Producto" que en realidad son de gestión de proyectos— dentro de una sola fuente (LinkedIn) y con un alcance geográfico autolimitado (Argentina). Por eso aplica poco y, a veces, a roles mal calibrados.**

## Solución candidata

Un agente que reúne ofertas de varias fuentes, descarta con reglas las que no cumplen los criterios duros, puntúa el resto contra el perfil (incluida la detección de "PO de nombre, Project Manager de hecho") y envía por email solo las mejores.

## Fuera de alcance

- **Problema B:** conversión en entrevistas técnicas/caso → candidato a un agente de entrenamiento de entrevistas.
- Aplicar automáticamente a ofertas.
- Scraping de LinkedIn.
