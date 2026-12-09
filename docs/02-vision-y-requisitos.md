# Fase 2 · Visión y requisitos

_Estado: ✅ Aprobada (2026-11-25) · Ajustes posteriores: HU-12 CA2 (dudosas aceptables, 2026-11-27); HU-08 CA2–CA3 (mixto con aviso, 2026-11-26); HU-08 CA2 y HU-12 CA1 (caso testigo reconstruido); HU-06 CA1, CA2, CA4 y CA6 (híbridos flexibles, horario laboral 8–19 AR —endurecido el mismo día— y modalidad contradictoria). Ver bitácora._

## Visión

> **Que Abel dedique sus pocas horas semanales a aplicar bien, no a buscar.** Cada lunes recibe un email con las mejores ofertas de producto remotas para las que realmente encaja, con el porqué de cada una, y las señales de alerta ya marcadas.

**Usuario:** Abel (único usuario). PM/PO con 6+ años, perfil técnico y de Applied AI, inglés C1, en Tandil (UTC-3). Abierto a empresas de cualquier país si puede trabajar en horario local (8:00–19:00).

## Recorrido del agente (story map)

| Configurar | Recolectar | Filtrar | Evaluar | Entregar | Mejorar |
|---|---|---|---|---|---|
| HU-01 Setup de cuentas | HU-02 LinkedIn (Gmail) | HU-05 Dedupe | HU-07 Scoring | HU-09 Resumen semanal | HU-12 Set de evaluación |
| | HU-03 Himalayas | HU-06 Filtros duros | HU-08 Detector de rol de proyecto | HU-10 Alerta inmediata | |
| | HU-04 Otras fuentes _(corte 2)_ | | | HU-11 Corrida automática | HU-13 Seguimiento del embudo _(corte 2)_ |

**Corte 1 (walking skeleton):** HU-01 a HU-03 y HU-05 a HU-12.
**Corte 2:** HU-04 y HU-13.

## Historias de usuario y criterios de aceptación

### HU-01 · Setup de cuentas
**Como** Abel, **quiero** una guía paso a paso para configurar LinkedIn, Gmail y Gemini, **para** dejar el agente funcionando sin costo y sin exponer credenciales.
- CA1: La guía cubre alertas de LinkedIn, contraseña de aplicación de Gmail y la API key de Gemini, con links directos.
- CA2: Ningún paso requiere medios de pago.
- CA3: Las credenciales quedan solo en GitHub Secrets o en un `.env` local que está en `.gitignore`.
- CA4: El acceso a Gmail no vence solo y se puede revocar en cualquier momento.

### HU-02 · Ofertas de LinkedIn
**Como** Abel, **quiero** que el agente lea mis alertas de empleo de LinkedIn en Gmail, **para** no revisarlas a mano.
- CA1: Lee solo los emails del remitente de alertas de LinkedIn, posteriores a la última corrida.
- CA2: Extrae título, empresa, ubicación y link de cada oferta del email.
- CA3: Abre el buzón en **modo solo lectura**: no modifica, borra, mueve ni marca como leído ningún email.
- CA4: Las ofertas de LinkedIn quedan marcadas como `preliminar` porque el email no trae la descripción (la modalidad "remoto" de la etiqueta no está confirmada, ver HU-06 CA6).

### HU-03 · Ofertas de Himalayas
**Como** Abel, **quiero** que el agente traiga las ofertas de producto de Himalayas elegibles desde Argentina, **para** ampliar el universo más allá de LinkedIn.
- CA1: Busca al menos "Product Manager" y "Product Owner" con filtro de país Argentina.
- CA2: Normaliza cada oferta al esquema común (`Job`).
- CA3: Si la fuente falla, la corrida sigue con las demás y el error queda registrado.

### HU-04 · Otras fuentes _(corte 2, adelantada: H9, antes del H7)_
**Como** Abel, **quiero** sumar Get on Board, Remotive, We Work Remotely, Remote OK y Working Nomads, **para** tener más cobertura.
- CA1: Cada fuente respeta sus términos (atribución y link a la oferta original).
- CA2: Agregar una fuente no requiere tocar el filtrado ni el scoring.

### HU-05 · Sin duplicados
**Como** Abel, **quiero** ver cada oferta una sola vez, **para** no perder tiempo con repetidas.
- CA1: La misma oferta publicada en dos fuentes aparece una vez (empresa + título normalizados).
- CA2: Una oferta ya evaluada en una corrida anterior no se vuelve a evaluar ni a enviar.
- CA3 _(propuesto en el H8, 2026-12-09; falta el OK de Abel)_: Si dos fuentes **distintas** publican la misma empresa con títulos que solo difieren en el nivel (Senior, Sr, Jr…) o en un paréntesis, la oferta se muestra una sola vez, con el link de la otra en "también en".

### HU-06 · Filtros duros
**Como** Abel, **quiero** que se descarten automáticamente las ofertas que no cumplen mis no-negociables, **para** no verlas nunca.
- CA1: Se descartan las ofertas **presenciales** y las **híbridas con asistencia obligatoria** (días fijos de oficina, ej.: "3 días por semana en la oficina"). Las **híbridas flexibles** (la persona elige cuándo ir, "remote-friendly", encuentros ocasionales) y las híbridas sin detalle **pasan con la advertencia** ⚠️ "híbrido: confirmar si admite 100% remoto desde Tandil".
- CA2: Se descartan las que exigen **residir o tener permiso de trabajo** en un país o región que no incluye a Argentina (ej.: "must be based in the US", "EU residents only"). El país de la empresa no importa.
- CA3: Se descartan los roles de Project Manager, PMO, Delivery Manager y Scrum Master como rol principal.
- CA4: **Todo el horario que exige la oferta tiene que entrar en 8:00–19:00 hora Argentina.**
  - Si exige una **jornada** en un huso (ej.: "9–5 PST", "must work CET hours"), se toma la jornada completa: si cae fuera de 8–19 AR, se descarta. Si se pasa por **1 hora como máximo**, pasa con advertencia ⚠️ "el horario termina después de las 19 (o empieza antes de las 8)".
  - Si exige **N horas de solapamiento** con un huso (ej.: "4 h overlap with CET"), alcanza con que esas N horas entren en 8–19 AR dentro del horario laboral de ese huso.
  - Si la exigencia es **ambigua** (ej.: "substantial overlap with MT", "overlap with US hours" sin cantidad), pasa con advertencia ⚠️ "confirmar horario".
  - Sin exigencia de horario: pasa.
- CA5: Las reglas son código determinístico (sin LLM) y cada descarte guarda su motivo, para poder auditarlo.
- CA6: **La descripción manda sobre la etiqueta.** Si la etiqueta de modalidad de la fuente (ej.: "Remoto" en LinkedIn) contradice la descripción (ej.: "modelo híbrido"), se aplica la regla de CA1 según la descripción y la oferta muestra ⚠️ "modalidad contradictoria: la publicación dice remoto, la descripción dice híbrido".

### HU-07 · Puntaje de ajuste
**Como** Abel, **quiero** que cada oferta tenga un puntaje y una explicación breve, **para** decidir rápido a cuál aplicar.
- CA1: Cada oferta recibe score 0–100, señales de cultura de producto, red flags, ajuste de seniority (`under` / `fit` / `over`) y "por qué aplicar" (1–2 líneas conectadas con experiencia concreta del perfil).
- CA2: El scoring sigue las reglas de este documento (ver "Reglas de scoring").
- CA3: El perfil se envía al modelo sin datos de contacto.
- CA4: Si se agota la cuota del modelo, las ofertas pendientes se evalúan en la corrida siguiente; no se pierden.

### HU-08 · Detector "PO de nombre, Project Manager de hecho"
**Como** Abel, **quiero** que el agente me avise cuando un rol de "producto" es en realidad de gestión de proyectos, **para** no repetir la experiencia de la oferta rechazada.
- CA1: Cada oferta se clasifica como `product`, `project` o `mixed`.
- CA2: En el set de evaluación, el **caso testigo reconstruido** y las ofertas reales que Abel etiquetó como `project` (mínimo 3) se clasifican como `project` o `mixed`. _(Ajustado el 2026-11-26: varias "aplicaría" también piden presupuesto y plazos, así que el texto no separa project de mixed con precisión.)_
- CA3: Las ofertas `project` bajan de puntaje (≤ 65) y se muestran con ⚠️ "posible rol de proyecto". Las `mixed` se muestran con ⚠️ "rol mixto producto/proyecto", sin bajar de puntaje.
- _Límite conocido:_ el detector solo ve el texto de la oferta. Un rol de proyecto que no se nota en el texto (como el caso real, detectado en la segunda entrevista) puede pasar.

### HU-09 · Resumen semanal
**Como** Abel, **quiero** recibir los lunes un email con las mejores ofertas de la semana, **para** planificar mis horas de aplicación.
- CA1: Incluye hasta 10 ofertas con score ≥ 70, ordenadas por score.
- CA2: Cada oferta muestra score, título, empresa, fuente, señales, red flags, advertencias, "por qué aplicar" y link.
- CA3: Si no hay ofertas ≥ 70, no se envía nada.
- CA4: Se lee en ≤ 15 minutos.
- CA5 _(2026-12-02)_: Cada oferta muestra la fecha (de publicación o de la alerta de LinkedIn) y hace cuántos días fue. Las de LinkedIn no se excluyen por antigüedad: piden confirmar que sigan abiertas y, desde los 7 días, llevan ⚠️. El agente no puede saber si LinkedIn cerró la búsqueda (RNF-04).
- CA6 _(2026-12-02, ampliado el 2026-12-03 por el H9)_: Las ofertas con vencimiento publicado y ya cumplido no van en ningún email. Las de Himalayas y Remotive que ya no aparecen en la última lectura llevan un aviso, sin excluirse; si pasan 7 días sin aparecer, salen del resumen. Las de Get on Board que ya no aparecen, o que no se vieron en 24 h, se excluyen (lo piden sus términos).

### HU-10 · Alerta inmediata
**Como** Abel, **quiero** enterarme el mismo día de una oferta excelente, **para** aplicar entre los primeros.
- CA1: Se envía el día en que aparece una oferta con score ≥ 90 (y no preliminar).
- CA2: Esa oferta igual aparece en el resumen semanal.
- CA3 _(2026-12-04, pedido de Abel)_: Todas las alertas de una corrida llegan en un solo email, agrupadas por empresa; la empresa con la mejor oferta va primero.

### HU-11 · Corrida automática
**Como** Abel, **quiero** que el agente corra solo todos los días, **para** no tener que acordarme.
- CA1: Corre una vez por día en GitHub Actions.
- CA2: Si una corrida falla por completo, Abel se entera (email de error o notificación de GitHub).
- CA3: El estado (ofertas vistas y evaluadas) se conserva entre corridas.
- CA4 _(propuesto en el H7, 2026-12-03; falta el OK de Abel)_: Si una fuente cumple 3 días sin leerse bien, llega un aviso, una sola vez por caída.

### HU-12 · Set de evaluación
**Como** Abel, **quiero** comprobar que el puntaje coincide con mi criterio antes de confiar en él, **para** no perder ofertas buenas.
- CA1: Existe un set de ~20 ofertas reales etiquetadas por Abel (aplicaría / no aplicaría / es project), con al menos 3 `project` y el caso testigo reconstruido (marcado como reconstruido).
- CA2: El agente no tiene **falsos negativos** en las que Abel sí aplicaría (todas quedan ≥ 70). _(Ajuste del 2026-11-27: una "aplicaría" que Abel marca como dudosa aceptable —la tomaría si no hubiera nada mejor— puede quedar debajo de 70, desde su `scoreMinimo`.)_
- CA3: La evaluación se puede volver a correr con un comando cuando cambian las reglas o el modelo.

### HU-13 · Seguimiento del embudo _(corte 2)_
**Como** Abel, **quiero** registrar qué pasó con cada oferta (aplicada, entrevista, descartada y por qué), **para** medir las métricas de éxito y calibrar el scoring.
- CA1: El registro no obliga a entrar a otra herramienta a diario.
- _Aprobados por Abel el 2026-12-04:_
- CA2: Cada oferta enviada tiene un código. Respondiendo un email del agente con `#código estado` (y un motivo opcional), queda registrado en la corrida siguiente.
- CA3: Una oferta registrada no vuelve a llegar en alertas ni resúmenes.
- CA4: El resumen del lunes muestra el embudo de la semana y el acumulado.
- CA5: Si una línea no se entiende, llega un aviso con esa línea.

## Reglas de filtrado y scoring

### Criterios duros (HU-06)

| Criterio | Regla |
|---|---|
| Modalidad | Remoto: pasa. Híbrido flexible o sin detalle: **pasa con advertencia**. Híbrido con días fijos de oficina o presencial: se descarta. **Se decide por la descripción**, no por la etiqueta de la fuente; si se contradicen, advertencia de modalidad contradictoria. |
| Elegibilidad | No exige residir ni tener permiso de trabajo fuera de Argentina. El país de la empresa no importa. |
| Horario | Todo el horario exigido entra en 8:00–19:00 hora Argentina (UTC-3). Jornada que se pasa ≤ 1 h → pasa con advertencia. Solapamiento de N horas → alcanza con que esas N horas entren. Ambiguo → pasa con advertencia. |
| Familia de rol | Producto: PM, PO, Product Analyst, Technical PM, AI PM, Group PM. **El título no alcanza**: el contenido se valida en el scoring. |
| Exclusión | Project Manager, PMO, Delivery Manager, Scrum Master como rol principal. También roles cercanos que no son PM: Product Engineer, Product Operations, Product Marketing, Product Designer (decisión del 2026-11-26). |
| Jornada | Solo tiempo completo: se descartan pasantías (Intern, pasantía) y medio tiempo (en el título o "part-time role" en la descripción). Decisión del 2026-11-26. |
| Idiomas | Abel habla inglés y español. Se descarta si **exige** otro idioma (en el título o como requisito: fluent, native, excluyente…). Deseable o plus: neutro. Si acepta español como alternativa ("Spanish and/or Portuguese"), pasa. Decisión del 2026-11-26. |
| LinkedIn remoto publicado para otro país | Pasa con advertencia "confirmar si contrata desde Argentina": Abel la quiere ver siempre que pueda trabajar desde Argentina (decisión del 2026-11-26). |

Referencia rápida (jornada 9–17 de cada zona, expresada en hora Argentina):

| Zona | 9–17 local = hora AR | Si exige la jornada completa | Si exige 4 h de solapamiento |
|---|---|---|---|
| US Eastern (UTC-5) | 11–19 | ✅ | ✅ |
| US Central (UTC-6) | 12–20 | ⚠️ pasa con advertencia (1 h después de las 19) | ✅ |
| US Mountain (UTC-7) | 13–21 | ❌ | ✅ (13–17 AR) |
| US Pacific (UTC-8) | 14–22 | ❌ | ✅ (14–18 AR) |
| UK (UTC+0) | 6–14 | ❌ | ✅ (8–12 AR) |
| Europa Central (UTC+1) | 5–13 | ❌ | ✅ (8–12 AR) |
| India (UTC+5:30) | 0:30–8:30 | ❌ | ❌ (solo 0,5 h) |

_Valores sin horario de verano; el código usa la fecha real._

### Criterios blandos (HU-07)

| Señal | Efecto |
|---|---|
| Discovery, research con usuarios, outcomes, OKRs, KPIs, experimentación | ➕ Cultura de producto |
| AI PM / Technical PM; AI, LLMs, agentes | ➕➕ Lo que más le tienta (el perfil técnico es una fortaleza) |
| Product Manager | ➕ Objetivo de carrera (PO también calza) |
| Product Analyst / Business Analyst | ➖ Rol secundario: le interesa, pero menos que PM o PO |
| Startup / scale-up | ➕➕ Lo que busca |
| Producto propio | ➕ Preferido |
| Consultora / staffing con cliente final | ➖ leve (no se descarta) |
| Corporación grande y burocrática (ej.: banco global multinacional) | ➖ No la quiere (los bancos locales ágiles no restan) |
| Producto de usuario final | ➕ Preferido |
| APIs / plataformas / producto técnico | ➕ Experiencia fuerte |
| Fintech / pagos / finanzas corporativas | ➕ Dominio fuerte |
| Banca tradicional | Neutro (no es lo que prioriza) |
| Senior / Sr / Lead, con o sin gente a cargo | ➕ Calza (lideró equipos de 8 a 20 personas) |
| Head of Product | ➕ Calza (experiencia liderando equipos) |
| Director / VP | Neutro con advertencia |
| Junior / Trainee | ➖ Sobrecalificado |
| Contractor que respeta feriados de Argentina | ➕ Deseable |
| Implementar o configurar un producto enlatado de terceros (Salesforce, SAP…) | ➖ (poco margen de mejora para un PM; decisión del 2026-11-26) |
| Relación de dependencia o contractor | Neutro (indiferente) |
| Salario publicado ≥ USD 2.500 / ARS 4.700.000 brutos mensuales | ➕ |
| Salario publicado un poco por debajo | Neutro con advertencia (no se descarta) |
| Salario no publicado | Neutro, sin advertencia (es lo más común) |
| Viajes hasta 1 vez por mes | Neutro |
| Viajes más frecuentes | ➖ con advertencia |
| Guardias (on-call) | Neutro con advertencia que muestre la frecuencia |
| Tareas de QA dentro del rol | Neutro |
| Portugués u otro idioma deseable | Neutro (el excluyente es filtro duro: ver Criterios duros) |
| **Trabajo regular los fines de semana** | ⛔ Tope de score 40: no llega al resumen |
| Jornada exigida que se pasa ≤ 1 h de 8–19 AR | Neutro con advertencia (lo decide Abel) |
| Híbrido flexible, sin detalle o contradictorio | Neutro con advertencia (no baja el score: lo decide Abel) |

_Las señales con tope las evalúa el modelo (no son filtros duros, porque se expresan de muchas formas). Se guardan en `config/criterios.ts`._

### Señales de rol de proyecto (HU-08)

- Foco en plazos, cronogramas, Gantt, seguimiento de tareas, reportes de avance.
- "Asegurar la entrega en tiempo y forma" como responsabilidad principal.
- Ausencia de discovery, problema, usuario, métricas de producto, outcomes, hipótesis.
- Requisitos tipo PMP, PMBOK, gestión de presupuestos de proyecto.
- "Scrum híbrido", "metodología mixta" o waterfall; foco en indicadores de proyecto (alcance, tiempo, costo / triple restricción). _Caso real: el trabajo actual de Abel._

## Requisitos no funcionales

| ID | Requisito |
|---|---|
| RNF-01 | **Costo mínimo**: capas gratuitas y servicios sin cargo, salvo el modelo principal (Claude Haiku 5.5, pago por uso, estimado en menos de USD 1 por mes). Ajustado el 2026-12-02 por decisión de Abel; antes era costo $0. |
| RNF-02 | **Presupuesto de pedidos al modelo.** Principal desde el 2026-12-02: Claude Haiku 5.5, con un tope de 50 pedidos/día en el agente. Primer respaldo: Gemini, compatible con la capa gratuita de Gemini (`gemini-3.6-flash`: 20 pedidos/día, 5 por minuto y 250K tokens por minuto, verificado en AI Studio; cuota por proyecto de Google Cloud). Después, GitHub Models y Groq (capas gratuitas). |
| RNF-03 | **Privacidad y seguridad**: perfil sin datos de contacto al modelo; credenciales fuera del repo y del chat. La contraseña de aplicación de Gmail da acceso completo al buzón, por eso: (a) vive solo en GitHub Secrets / `.env` local, (b) el código abre el buzón en **solo lectura** y busca solo emails de LinkedIn, (c) solo envía emails a la propia cuenta de Abel, (d) se revoca desde https://myaccount.google.com/apppasswords. |
| RNF-04 | **Legalidad**: sin scraping; se respetan los términos de cada fuente. |
| RNF-05 | **Confiabilidad**: una fuente caída no corta la corrida; la cuota agotada no pierde ofertas. |
| RNF-06 | **Trazabilidad**: cada oferta guarda fuente, link original y motivo de descarte o puntaje. |
| RNF-07 | **Calidad técnica desde el día 1**: pruebas y CI (lección de rutina-app). |

## Métricas de éxito (8 semanas desde la puesta en marcha)

| Métrica | Hoy | Objetivo |
|---|---|---|
| Tiempo semanal dedicado a filtrar | mayor parte de 1–2 h | ≤ 15 min |
| Aplicaciones / mes | ~15 | ~30, todas con score ≥ 70 |
| Entrevistas / mes | ~2,5 | ≥ 4 |
| Ofertas descartadas en entrevista por "no es un rol de producto" | 1 de 1 | 0 |

## Preguntas cerradas al aprobar

- [x] Zonas horarias: reemplazado el 2026-11-25 por la regla de horario 8:00–19:00 AR (HU-06 CA4).
- [x] HU-13 (seguimiento del embudo) se mantiene en el **corte 2**.
- [x] Umbrales **70 / 90** como valores iniciales; se calibran con HU-12.
