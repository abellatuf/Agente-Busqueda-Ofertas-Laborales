# 02 · Criterios de búsqueda y scoring

_Estado: borrador — 2026-11-25_

## Perfil base (del CV)

- **Rol:** Product Manager / Product Owner, 6+ años (Accenture, EY vía Acsys, Citibank vía Flock IT).
- **Dominios:** Fintech y pagos regulados (BCRA, eCheq, CEDIP, billeteras digitales), networking enterprise, ERP / financial planning.
- **Diferenciales:** Product Discovery, transformación de proyecto a producto, liderazgo de equipos cross-funcionales (8–20 personas), **Applied AI** (agentes multi-agente, evaluación de LLMs, Spec Driven Development), perfil técnico (TypeScript, APIs, SQL, Power BI).
- **Idiomas:** español nativo, inglés C1.
- **Ubicación:** Tandil, Argentina (UTC-3).

## Criterios duros (si no se cumplen, la oferta se descarta)

| Criterio | Regla |
|---|---|
| Modalidad | 100% remoto. Se descarta híbrido/presencial. |
| Elegibilidad | Contratable desde Argentina o LATAM (o "anywhere"). Se descarta "remote US only", "EU only", etc. |
| Familia de rol | Producto: PM, PO, Product Analyst, Technical PM, AI PM, Group PM. **El título no alcanza**: se valida por el contenido (ver señales). |
| Exclusión | Project Manager, PMO, Delivery Manager, Scrum Master como rol principal. |

## Criterios blandos (suman o restan puntaje)

| Señal | Efecto |
|---|---|
| Menciona discovery, research con usuarios, outcomes, OKRs, experimentación | ➕ Cultura de producto |
| Fintech / pagos / banca / regulado | ➕ Dominio fuerte |
| AI / LLMs / agentes / producto técnico / APIs / plataforma | ➕ Diferencial (perfil técnico es una fortaleza, no un riesgo) |
| Seniority Senior / Sr / Lead individual contributor | ➕ Calza |
| Seniority Junior / Trainee | ➖ Sobrecalificado |
| Head of Product / Director / VP | ➖ Probable "más senior"; se muestra con advertencia |
| Salario publicado ≥ USD 2.500 / ARS 4.700.000 brutos | ➕ |
| Salario publicado un poco por debajo | Neutro con advertencia (no se descarta) |
| Salario no publicado | Neutro (es lo más común) |

## Detector "PO de nombre, Project Manager de hecho"

Aprendizaje de la oferta rechazada. Señales de alerta en la descripción:

- Foco en **plazos, cronogramas, Gantt, seguimiento de tareas, reportes de avance** a stakeholders.
- "Asegurar la entrega en tiempo y forma" como responsabilidad principal.
- Ausencia total de: discovery, problema, usuario, métricas de producto, outcomes, hipótesis.
- Requisitos tipo PMP, PMBOK, gestión de presupuestos de proyecto.

Si aparecen varias → se muestra con la etiqueta ⚠️ **"posible rol de proyecto"** y baja de puntaje.

## Salida del scoring (por oferta)

```
[87/100] Senior Product Manager — Empresa X (Remote LATAM)
✅ Fintech/pagos · ✅ Menciona discovery y OKRs · ✅ AI
⚠️ Salario no publicado
Por qué aplicar: <1–2 líneas conectando la oferta con experiencia concreta del CV>
Link: ...
```

## Preguntas abiertas

- Umbral mínimo de puntaje (propuesta: 70 para el resumen, 90 para alerta inmediata). Se calibra con el set de evaluación.
- Zonas horarias aceptables para remoto internacional (ej.: hasta UTC-6 / UTC+1).

_Resuelto:_ frecuencia y canal → email (resumen semanal + alerta inmediata). Ver [03-diseno-tecnico.md](03-diseno-tecnico.md).
