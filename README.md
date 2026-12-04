# Agente de Búsqueda de Ofertas Laborales

Agente de IA que busca, filtra y puntúa ofertas de trabajo de **Producto (PM / PO) remotas** contra el perfil real de Abel, y le envía por email solo las que valen la pena.

Este repositorio documenta el diseño y la construcción del agente con **Spec Driven Development (SDD)**. Cada fase produce una especificación que funciona como contrato para la siguiente. No se pasa a una fase sin aprobar la anterior.

## Estado del proceso

| # | Fase | Estado |
|---|------|--------|
| 1 | [Definición del problema](docs/01-definicion-del-problema.md) | ✅ Aprobada |
| 2 | [Visión y requisitos](docs/02-vision-y-requisitos.md) (historias, criterios de aceptación, RNF, métricas, reglas de filtrado y scoring) | ✅ Aprobada |
| 3 | [Diseño del agente](docs/03-diseno-del-agente.md) (fuentes, arquitectura, módulos, modelos, presupuesto de pedidos, salida, evals, trazabilidad) | ✅ Aprobada |
| 4 | [Plan de tareas por hitos](docs/04-plan-de-tareas.md) | ✅ Aprobada |
| 5 | [Implementación y validación](docs/05-implementacion.md) | 🔨 En curso: H0 ✅, H1 ✅, H2 ✅, H3 ✅, H4 ✅, H5 ✅, H6 ✅, H9 ✅, H7 en main (faltan el fallo forzado y las 3 corridas) |

Documentos de apoyo: [Guía de setup](docs/guia-setup.md) (LinkedIn, Gmail, Gemini) · [Backlog futuro](docs/backlog-futuro.md) · [Candidatos al set de evaluación](evals/candidatos/)

## Premisas fijas

- **Costo $0.** Capa gratuita de Gemini, GitHub Actions, Gmail y fuentes públicas. Cada decisión se evalúa también por cuántos pedidos al modelo consume.
- **Humano en el circuito:** el agente recomienda; Abel decide y aplica. El agente nunca aplica a una oferta.
- **Push, no pull:** con 1–2 h/semana, las ofertas llegan por email; no hay que ir a revisar ninguna herramienta.
- **Legal:** solo APIs, RSS y emails propios. Nada de scraping de LinkedIn.
- **Privacidad:** al modelo se le envía un perfil sin datos de contacto. Las credenciales nunca se suben al repo ni se pegan en el chat.
- **El código filtra, el LLM interpreta** (aprendizaje de [AgenteKPIs](https://github.com/abellatuf/AgenteKPIs)).

> 🔁 **¿Retomás el trabajo en otro chat?** Empezá por la [bitácora del proyecto](#caso-de-estudio-bitácora-del-proyecto).

---

## Caso de estudio: bitácora del proyecto

### Cómo trabajamos

- **Spec Driven Development** fase por fase. No se avanza sin la aprobación explícita de Abel.
- Todo en español: el README tiene el índice y la bitácora, y cada fase vive en su archivo de `docs/`.
- Abel define y decide. El asistente propone, cuestiona y redacta.
- Se reutiliza lo aprendido en AgenteKPIs, User-Persona Agente y Story-Map Agente (reglas en código, capa de modelos con Gemini + respaldo, evaluaciones, humano en el circuito).

### Recursos

| Recurso | Detalle |
|---------|---------|
| Repositorio | [abellatuf/Agente-Busqueda-Ofertas-Laborales](https://github.com/abellatuf/Agente-Busqueda-Ofertas-Laborales) (privado) |
| Perfil | CV de Abel (EN). El agente usa una versión en texto **sin datos de contacto** (`config/perfil.md`). |
| Caso testigo | Oferta de "PO" aceptada en el proceso y rechazada por Abel: en la práctica era un rol de Project Manager sin cultura de producto. **No se guardó el texto**: se reconstruye con Abel en el H4. |
| Set de evaluación | Candidatos: [OneClick Code · Platform PO](evals/candidatos/oneclick-code-platform-po.md) y [Pomelo · PM](evals/candidatos/pomelo-product-manager.md) (ambos positivos). |
| Modelos | **Claude Haiku 5.5** (pago por uso) como principal; respaldo en cadena con Gemini (`gemini-3.6-flash`), **GitHub Models** y **Groq** (capas gratuitas). |
| Ejecución | GitHub Actions (cron diario, 8:00 hora Argentina). |
| Email | Gmail con **contraseña de aplicación** "Agente Ofertas": IMAP para leer las alertas de LinkedIn (solo lectura) y SMTP para enviarle los resúmenes a Abel. |
| Alertas de LinkedIn | PM · Argentina · Remoto; PO · Argentina · Remoto; PO · Todo el mundo (preexistente). |
| Secrets | `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `GEMINI_API_KEY` ✅ |

### Bitácora de decisiones

| Fecha | Fase | Decisión |
|-------|------|----------|
| 2026-11-25 | 1 | Arranca el proyecto. Hipótesis inicial: "Abel no consigue posiciones que se ajusten a sus necesidades"; solución candidata: agente que busque en LinkedIn. Antes de codear se valida en qué etapa del embudo está el problema. |
| 2026-11-25 | 1 | Datos de 2 meses: 30+ aplicaciones → 5 entrevistas (~15%) → 1 RR.HH., 3 técnica/caso, 1 oferta rechazada. 1–2 h/semana disponibles. Solo LinkedIn. |
| 2026-11-25 | 1 | Diagnóstico: la parte alta del embudo funciona; el cuello de botella es el **tiempo** consumido en filtrar, una **fuente única** y un **alcance geográfico autolimitado**. El drop-off en la etapa técnica es un **problema B**, fuera de alcance. |
| 2026-11-25 | 1 | La oferta rechazada enseña que **el título no sirve como filtro**: PO/PM/PA dependen de la metodología; importa el contenido y la cultura de producto. |
| 2026-11-25 | 1 | Inglés C1 validado → se habilita el remoto internacional para LATAM. El feedback de inglés se toma como ruido. |
| 2026-11-25 | 1 | **Abel aprueba el problema y el MVP** ("perfecto") y pide pasar al diseño. |
| 2026-11-25 | — | Revisión del CV: se actualiza el inglés a C1 (antes "Upper Intermediate"). La seniority **no** se pone en el título (decisión de Abel: varía por empresa); se comunica con impacto. |
| 2026-11-25 | 3 | Fuentes validadas con pedidos reales: Himalayas (159 ofertas de producto elegibles desde Argentina), Get on Board, Remotive, We Work Remotely, Remote OK, Working Nomads. |
| 2026-11-25 | 3 | Abel descarta Notion como salida: obligaría a ir a revisar. Se elige **email** (push): resumen semanal + alerta inmediata. |
| 2026-11-25 | 3 | Abel pide **LinkedIn desde el primer corte**, vía alertas por email. Las ofertas de LinkedIn reciben puntaje preliminar (el email no trae la descripción). |
| 2026-11-25 | 3 | Abel elige la **capa gratuita de Gemini**. Por privacidad, al modelo se le envía el perfil sin datos de contacto. |
| 2026-11-25 | — | Abel pide trabajar con **SDD**, como en sus otros agentes. Se reestructura la spec en 5 fases (mismo formato que Story-Map Agente). Las decisiones de diseño tomadas quedan como **borrador adelantado** de la Fase 3, a aprobar después de la Fase 2. |
| 2026-11-25 | 3 | Restricción detectada en User-Persona Agente: `gemini-3.6-flash` admite ~20 pedidos/día en la capa gratuita. Se propone **evaluar ofertas en lotes** (hasta 10 por pedido) y OpenRouter `:free` como respaldo. |
| 2026-11-25 | 3 | Setup de Gmail: publicar la app OAuth (Gmail API) exigía página principal, política de privacidad y un **dominio verificado propio**. Se recomienda y Abel elige la **contraseña de aplicación** (IMAP/SMTP): setup de 3 minutos, no vence. Contra: da acceso completo al buzón; se mitiga con IMAP en modo solo lectura, envío solo a Abel, contraseña solo en GitHub Secrets y revocable. Abel ya generó la contraseña "Agente Ofertas". El proyecto de Google Cloud deja de usarse. |
| 2026-11-25 | 2 | **Se aprueba la Fase 2**, con las propuestas de las preguntas abiertas: zona horaria **UTC-6 a UTC+1** (pasa a criterio duro, HU-06 CA4), HU-13 en el **corte 2** y umbrales **70 / 90** iniciales. |
| 2026-11-25 | 3 | La Fase 3 pasa a **revisión**. Se agregan el rol del agente (pipeline batch, el LLM solo evalúa), los módulos del código, el manejo de respuestas inválidas del modelo, Vitest + CI y la tabla de trazabilidad HU → componente. |
| 2026-11-25 | 3 | **Se aprueba la Fase 3**, con la corrida diaria a las **8:00 hora Argentina**. |
| 2026-11-25 | 4 | Borrador de la Fase 4: 9 hitos (H0 a H8). **Walking skeleton sin modelo** (H1–H3) antes de gastar cuota; set de evaluación (H4) antes del scoring (H5); pruebas y CI desde H0. |
| 2026-11-25 | 4 | Abel decide **no usar talles** en los hitos. Carga `GMAIL_USER` y `GMAIL_APP_PASSWORD` en GitHub Secrets. Pide un paso a paso detallado de las alertas de LinkedIn (agregado a la guía, con la verificación del email principal de LinkedIn). |
| 2026-11-25 | 2, 4 | **No se guardó el texto de la oferta rechazada.** Se ajustan HU-08 CA2 y HU-12 CA1: el caso testigo se **reconstruye** con Abel en el H4 y se suman al menos 3 ofertas reales etiquetadas `project`. Límite conocido: el caso real se detectó en la segunda entrevista, no en el texto; las preguntas de entrevista para detectar cultura de producto quedan en el backlog (Problema B). |
| 2026-11-25 | — | Alertas de LinkedIn configuradas. Los links no fijaban la ubicación (LinkedIn ponía "Estados Unidos"): se carga a mano y la guía se corrige. Abel mantiene una alerta preexistente de "Product Owner" en todo el mundo; los filtros duros descartan lo que no aplique. |
| 2026-11-25 | 2 | **Ajuste de HU-06** (pedido de Abel): está abierto a empresas de cualquier país si puede trabajar en **horario local 8:00–19:00**. La regla de UTC-6 a UTC+1 se reemplaza por: el horario exigido debe tener **≥ 4 h dentro de 8:00–19:00 AR**; ambiguo → pasa con advertencia. La elegibilidad se define por **residencia / permiso de trabajo** exigido, no por el país de la empresa. Con esto pasan EE.UU. (las 4 zonas), UK y Europa Central; India no. |
| 2026-11-25 | 4 | Primer candidato al set de evaluación: **OneClick Code · Platform Product Owner** (leída la vista pública a pedido de Abel; se guarda un resumen propio). Etiqueta: aplicaría. Prueba el filtro de horario (US Mountain → 6 h dentro de 8–19 AR), salario por encima del mínimo, seniority `over` sin bajar de 70 y `roleType = product`. RR.HH. lo rechazó con respuesta estándar, sin motivo: el feedback de rechazo no sirve como señal; las métricas propias sí. |
| 2026-11-25 | — | `GEMINI_API_KEY` cargada. **Setup completo** (HU-01). |
| 2026-11-25 | 4 | Segundo candidato: **Pomelo · Product Manager** (fintech de tarjetas; texto pegado por Abel porque la vista pública da 404). Calce muy alto con el perfil. Abel aplicó, pero la descripción dice **híbrido**: con la regla vigente se habría descartado. |
| 2026-11-25 | 2 | **Ajuste de HU-06 CA1** (decisión de Abel): los **híbridos flexibles** o sin detalle **pasan con advertencia** ("confirmar si admite 100% remoto desde Tandil"); se siguen descartando los presenciales y los híbridos con días fijos de oficina. |
| 2026-11-25 | 2 | **Nuevo HU-06 CA6** (hallazgo de Abel): en Pomelo la etiqueta de LinkedIn decía **Remoto** y la descripción **híbrido**. La **descripción manda** sobre la etiqueta, y la oferta se marca con "modalidad contradictoria". Implica que en las ofertas de LinkedIn sin descripción (alertas por email) la modalidad remota no está confirmada. |

| 2026-11-25 | 4 | **Se aprueba la Fase 4.** Abel pregunta por los otros portales: no requieren alertas ni cuentas; el agente consulta sus APIs/RSS públicos directamente. Solo LinkedIn usa alertas por email. |
| 2026-11-25 | 5 | **H0 construido** en la rama `h0-esqueleto`: TypeScript ejecutado nativo por Node 24 (sin build), Vitest, CI en cada push, `.env.example`, `config/perfil.md` (sin contacto, con test que lo verifica), `config/criterios.ts`, módulos de Gmail IMAP (solo lectura), SMTP (destinatario fijo, con test) y Gemini (clave en header), y `npm run check:conexiones` + workflow manual "Verificar conexiones". 13 tests en verde en local. Falta correr la verificación con los Secrets reales. |
| 2026-11-25 | 5 | `h0-esqueleto` mergeada a `main`. |
| 2026-11-25 | 2, 5 | **Entrevista de perfil** (pedido de Abel, para afinar el modelo más allá del CV). Objetivo: crecer como **PM**; PO también le sirve. Le tientan **AI PM y Technical PM**. Product/Business Analyst interesan, pero menos. Prefiere **startup**, **producto propio** y **usuario final**; consultora acepta, con menos preferencia; no quiere corporaciones grandes y burocráticas (sí bancos locales ágiles). Contrato indiferente; deseable que un contractor respete los feriados AR. Viajes hasta 1 por mes. Guardias según frecuencia (advertencia), QA no es problema. **Portugués excluyente y trabajo regular los fines de semana: tope de score 40.** Salario no publicado pasa sin advertencia. Head of Product deja de restar (lideró equipos de 8–20). Nueva señal de rol de proyecto: "Scrum híbrido"/waterfall con foco en indicadores de proyecto (su trabajo actual). Cambios en `config/perfil.md`, `config/criterios.ts` y los criterios blandos de la Fase 2. Quedó sin responder qué industrias evitar. |
| 2026-11-25 | 2, 3, 5 | **Límites de Gemini verificados** en AI Studio: `gemini-3.6-flash` admite **20 RPD, 5 RPM y 250K TPM**. Se confirma el presupuesto (15 pedidos de scoring + 5 de reserva) y se agrega un ritmo de 1 pedido cada 15 s. Hallazgo: el uso del día ya iba en **24/20 RPD** y 4/5 RPM. La cuota es por proyecto de Google Cloud, así que otro agente o una prueba con la misma clave la consume. Para la corrida diaria conviene una clave en un **proyecto propio**. |
| 2026-11-25 | 3, 5 | Abel confirma que la clave de Gemini **se comparte con los otros agentes**, así que comparten los 20 RPD. Decisión: crear una **clave en un proyecto de Google Cloud propio** para este agente y reemplazar el Secret `GEMINI_API_KEY`. La guía de setup (paso 3) tiene el paso a paso. |
| 2026-11-25 | 3, 5 | **Corrección:** Abel aclara que la clave de este agente **ya estaba en un proyecto propio**. El 24/20 que se vio en AI Studio corresponde a otro proyecto (el compartido por los otros agentes). No hace falta cambiar el Secret. Para ver el uso de este agente, hay que elegir su proyecto en la página de uso. |
| 2026-11-25 | 3 | **Respaldo del modelo** (decisión de Abel): cadena **Gemini → GitHub Models → Groq**, todos en capa gratuita. Se descarta OpenRouter `:free` (solo 50 pedidos/día). Se pasa al siguiente ante un 429 o dos fallas seguidas; si fallan los tres, el lote queda en cola. Cada `JobScore` guarda qué modelo lo evaluó, y en el H4/H5 el set de evaluación también se corre con los respaldos. GitHub Models usa la cuenta de GitHub (en Actions, `GITHUB_TOKEN` con `models: read`, o un token personal si no alcanza). Groq necesita `GROQ_API_KEY` (guía, paso 3.1). `src/env.ts` lee las nuevas variables. |
| 2026-11-25 | 5 | `GROQ_API_KEY` cargada. **Verificar conexiones dio OK** en GitHub Actions (Gmail IMAP, Gemini y SMTP). GitHub avisó que `actions/checkout@v4` y `actions/setup-node@v4` corren con Node 20, deprecado: se pasan a `@v5`. **H0 cerrado.** |
| 2026-11-25 | 5 | Abel confirma que el **CI está en verde** y que llegó el email de prueba. `h0-esqueleto` mergeada a `main`. Abel aprueba arrancar el H1 y elige seguir en la misma rama. |
| 2026-11-25 | 5 | **H1 construido:** esquema `Job`, recolector de Himalayas (`country=AR`, pausa de 1 s entre pedidos, tope de páginas, tolera fallas), estado en `data/jobs.json` y `npm run collect`. 27 tests en verde. Corrida real: **165 ofertas distintas**, 92 PM, 9 PO y 64 de otros roles (Product Marketing, soporte, Director/VP), que el H3 tiene que filtrar. `timezoneRestrictions` pasa a `number[]` (husos respecto de UTC, como los da la API). |
| 2026-11-25 | 5 | `h0-esqueleto` (H1) mergeada a `main`. Abel aprueba el H2 y descarga 3 emails de alertas como `.eml` (sin cargar credenciales en la compu). |
| 2026-11-25 | 5 | **H2 construido:** lectura IMAP en solo lectura (EXAMINE + BODY.PEEK), parser del HTML de los emails (título, empresa, ubicación, **modalidad** y salario), anonimizador de casos de prueba y workflow manual "Probar recolección". 37 tests en verde. Hallazgo: los emails traen la etiqueta de modalidad ("En remoto", "Híbrido") → se agregan `location` y `workplace` al esquema `Job`. Las recomendaciones de LinkedIn traen ofertas de EE.UU. y de roles que no son de producto: el H3 las filtra. Falta probarlo con el buzón real. |
| 2026-11-25 | 5 | H2 mergeado a `main`. **"Probar recolección" dio OK** con el buzón real. **H2 cerrado.** Abel va a tener más emails de ejemplo el 2026-11-26: sirven los de formato distinto (PO, híbrido o presencial, salario en pesos). |
| 2026-11-25 | 2 | **Se endurece HU-06 CA4** (decisión de Abel): la regla de "≥ 4 h dentro de 8–19 AR" dejaba pasar jornadas completas de EE.UU. Pacífico o Europa Central que lo obligaban a trabajar de noche o de madrugada. Nueva regla: **todo el horario exigido entra en 8–19 AR**; una jornada que se pasa ≤ 1 h pasa con advertencia; un solapamiento de N horas alcanza con que esas N horas entren; lo ambiguo pasa con advertencia. OneClick Code ("solapamiento sustancial con MT") sigue pasando, ahora con advertencia. Abel pregunta por otras fuentes: Get on Board, Remotive, We Work Remotely, Remote OK y Working Nomads siguen en el H9 (corte 2). |
| 2026-11-25 | 5 | Abel aprueba el H3. **H3 construido:** dedupe entre fuentes (versión más completa + `alsoAt`) y filtros duros de rol, modalidad, elegibilidad y horario, cada descarte con motivo. Criterio: solo descartar ante evidencia clara; preferencias, horarios ocasionales y lo ambiguo pasan con advertencia. Corrida real en Himalayas: **59 de 165 pasan**; 103 descartes por no ser de producto y 3 por Project Manager. Se corrigieron 2 descartes injustos de la primera pasada (Avam: horario ocasional con dos zonas; OKX: preferencia por Singapur, no exigencia). 83 tests en verde. Pendiente: revisión de Abel y decidir qué hacer con las ofertas de LinkedIn remotas publicadas para otro país. |

| 2026-11-25 | 5 | **Revisión del H3 con la corrida real (Himalayas + LinkedIn):** 66 de 172 pasan y no hay descartes injustos claros. Ajustes: en LinkedIn la modalidad se toma del título si la tarjeta no la trae ("100% Remote", "(Remoto)"); el log informa cuántos emails se leyeron (solo salieron 6 ofertas de LinkedIn); el resumen agrupa bien los motivos. 84 tests en verde. Abel tiene que decidir sobre Product Engineer (PM), Product Operations, pasantías, idioma ruso y ofertas remotas de LinkedIn publicadas para otro país. |
| 2026-11-26 | 5 | **Decisiones de Abel sobre el H3:** se descartan pasantías, medio tiempo e idiomas excluyentes que no sean inglés o español (el portugués excluyente deja de ser tope de score y pasa a filtro duro); Product Engineer y Product Operations quedan afuera; las ofertas remotas de LinkedIn publicadas para otro país siguen pasando con advertencia. Corrida de Himalayas: 58 de 168 pasan. 94 tests en verde. Las 6 ofertas de LinkedIn se explican porque Abel había borrado los emails de ejemplo. |
| 2026-11-26 | 5 | Abel aprueba el **cierre del H3** y se mergea a main. |
| 2026-11-26 | 5 | Abel aprueba arrancar el **H4**. Borrador del set de evaluación: `evals/dataset.json` con 22 casos (20 de Himalayas elegidos entre los que pasan los filtros, para que haya señales de proyecto y de producto; Pomelo; el caso testigo), hoja `evals/etiquetado.md` y `npm run eval:estado`. Ya etiquetados: OneClick Code (es la misma oferta en Himalayas) y Pomelo. 97 tests en verde. |
| 2026-11-26 | 5 | **Etiquetas de Abel en el H4:** 18 aplicaría, 2 no aplicaría y 1 project (LURECRUITER, por presupuesto y plazos; la aceptaría si no hay nada mejor). Su criterio de project es más estricto que las señales de texto: aplicaría a roles de coordinación y UAT. Falta llegar a 3 project reales y reconstruir el caso testigo. |
| 2026-11-26 | 5 | **H4, segunda tanda:** 5 ofertas con presupuesto o plazos; Abel marca project a WRS Health ("Product Discovery & Project Manager") y aplicaría al resto. **Caso testigo reconstruido** con sus respuestas (empresa anonimizada). Nueva señal que resta: producto enlatado de terceros (Salesforce, SAP), por el no de Customertimes. Hay 2 de 3 `project` reales. |
| 2026-11-26 | 5 | **H4 completo:** desde LinkedIn, Abel marca project a Keppri (Product Owner para un banco, vía staffing) y no aplicaría a BYMA (híbrido en Buenos Aires). Se agrega "Jefe de Producto" a la familia de rol. Set final: 29 casos (22 aplicaría, 3 no aplicaría, 3 project reales y el caso testigo); `npm run eval:estado` da completo. |
| 2026-11-26 | 5 | Abel aprueba el **cierre del H4** y se mergea a main. |
| 2026-11-26 | 5 | Abel aprueba arrancar el **H5**. Construido: capa de modelos con cadena Gemini → GitHub Models → Groq (cada proveedor con su presupuesto diario, pausa y tamaño de lote, porque los respaldos aceptan pedidos de ~8.000 tokens), prompt con perfil, señales y la regla de project aprendida en el H4, validación del JSON, reglas determinísticas (tope, project ≤ 65, preliminar, salario bajo), cola, `npm run eval` y el workflow **Evaluar scoring**. `--puntuar` en **Probar recolección**. 118 tests en verde. |
| 2026-11-26 | 5 | **Primera corrida de Evaluar scoring: no aprueba (9 fallas).** Gemini saturado (503) y GitHub Models devolviendo `OK`: evaluó todo Groq. Se arregla la cadena (espera ante 5xx, sin gastar presupuesto; proveedor que falla dos veces queda fuera; 200 no-JSON = configuración). Abel decide que un rol **mixto** lleve aviso sin tope (HU-08 CA2–CA3 ajustados). Se recalibra el peso de las señales que restan. |
| 2026-11-26 | 5 | **Segunda corrida (solo Gemini): 5 fallas, todas falsos negativos.** La cadena ya tolera la saturación (3 pedidos para 29 casos). Los 4 project detectados y las 3 no_aplicaría debajo de las buenas. Se ajusta el prompt: requisitos de años, dominio o herramienta que no cumple restan poco y no bajan de 70. |
| 2026-11-26 | 5 | **Tercera corrida: Gemini saturado (503) en los dos intentos, nada evaluado.** La cadena ahora espera hasta ~5 min (20, 40, 80 y 160 s) antes de dejar a un proveedor saturado. |
| 2026-11-26 | 5 | **Cuarta corrida: cuota diaria de Gemini agotada (429).** Google cuenta los 503: los reintentos del día gastaron los 20 pedidos. La cadena ahora los cuenta y reintenta menos (30, 60 y 120 s). Del lote evaluado, 2 falsos negativos por restas acumuladas: el prompt ahora dice que no se acumulan por debajo de 70. |
| 2026-11-27 | 5 | **Quinta corrida (Gemini, 4 pedidos): 27 de 29.** Los project detectados y las no_aplicaría debajo de todas las buenas. Abel decide que Infinite Lambda (65) y Talent Connect (58) son **dudosas aceptables**: en el set llevan un piso de 55 (HU-12 CA2 ajustado). |
| 2026-11-27 | 5 | **H5 cerrado** con la aprobación de Abel. Evaluación con Gemini: 29 de 29 según los criterios ajustados (cero falsos negativos contando las 2 dudosas aceptables, los 4 project detectados, las no_aplicaría debajo de las buenas, 4 pedidos por corrida). Pendientes menores: GitHub Models sin diagnosticar y avisos del filtro que el modelo a veces repite. |
| 2026-11-27 | 5 | Abel aprueba arrancar el **H6**. Construido: plantillas de resumen semanal, alerta inmediata y error (HTML + texto), selección de ofertas (top 10 ≥ 70 de la semana; alerta ≥ 90 no preliminar; cada una sale una sola vez), `npm run digest` (`--preview`, `--prueba`, `--alertas`, `--resumen`) y el workflow **Probar emails**. 133 tests en verde. |
| 2026-11-30 | 5 | **Primera corrida de Probar emails:** 94 ofertas puntuadas, el resumen de prueba llegó, pero tardó ~29 min (Gemini saturado; Groq a 3 ofertas por minuto). Abel pide comparar dos modelos pagos. Se agregan **Claude Haiku 5.5** y **OpenAI gpt-6-luna** como proveedores opcionales (primeros en la cadena si tienen clave), con opción propia en **Evaluar scoring**, y un tope de 40 min a los workflows de recolección. 139 tests en verde. |
| 2026-12-02 | 5 | **Eval con Claude Haiku 5.5: 28 de 29** (3 pedidos, sin saturación). Falla Talent Connect (52, piso 55). El puntaje máximo es 88, así que con el umbral de 90 no saldrían alertas: falta decidir cómo calibrarlo. Detectó que Nomina pide estar en EE.UU. o Europa (el filtro no lo ve). Corrección: en la corrida del 30/11 Gemini puntuó 4 lotes y se saturó en el quinto. |
| 2026-12-02 | 5 | **Calibración para Haiku** (aprobada por Abel): la franja 90–100 arranca en 95 cuando el calce es excelente, el modelo no inventa ni niega experiencia, y el filtro advierte "Located in US or Europe". El umbral de alerta sigue en 90. 139 tests en verde. Falta repetir **Evaluar scoring**. |
| 2026-12-02 | 5 | **Eval con Haiku calibrado: 29 de 29** (3 pedidos, sin saturación). Turno y ASAPP en 90, Alpaca en 88: las alertas van a ser pocas. **Gemini: cuatro 503, sin evaluar** con el prompt nuevo. Corregido el aviso "rol mixto", que se omitía si otro aviso mencionaba "proyecto". |
| 2026-12-02 | 5 | Abel aprueba **Claude Haiku 5.5 como modelo principal**: la clave se suma a **Probar emails** y **Probar recolección**, y se mergea a main. RNF-01 pasa de costo $0 a costo mínimo (menos de USD 1 por mes, estimado). |
| 2026-12-02 | 5 | Segundo **Probar emails**. Una oferta de LinkedIn del resumen ya no aceptaba solicitudes. Abel decide **avisar la antigüedad, no excluir** (HU-09 CA5): cada oferta muestra fecha y días, con ⚠️ desde los 7 días en LinkedIn. Pendiente de su OK: excluir en Himalayas las vencidas y las que ya no aparecen. |
| 2026-12-02 | 5 | **Primera corrida real completa con Claude:** 118 de 118 puntuadas en 12 lotes, sin respaldos. 8 ofertas ≥ 90 (4 alertarían; las otras 4 son preliminares) y 98 ≥ 70. Propuesta: dejar el umbral de alerta en 90, pendiente del OK de Abel. |
| 2026-12-02 | 5 | Abel aprueba: en Himalayas, **excluir las vencidas y avisar las que ya no aparecen** (HU-09 CA6); **umbral de alerta en 90**. La corrida con Claude duró **6 min 19 s** (antes, 29 min). |
| 2026-12-02 | 4 | **Fuentes nuevas (H9):** Abel pide incorporar Get on Board, Remotive, We Work Remotely, Remote OK y Working Nomads **ni bien se termine con esto**. Falta confirmar si van antes o después del H7. |
| 2026-12-02 | 4 | Abel decide el orden: **H6 → H9 (fuentes nuevas) → H7 → H8**. Acepta que el agente tarde más en correr solo a cambio de tener más ofertas desde el primer día. |
| 2026-12-03 | 5 | **H6 cerrado** con la aprobación de Abel al formato de los emails. La consola de Anthropic muestra **USD 0,10** con fecha 2-12; el gasto del 3-12 todavía no figura. |
| 2026-12-03 | 5 | Abel aprueba arrancar el **H9**. Construidas las 5 fuentes. Prueba en vivo: 146 ofertas con posible título de producto, **5 pasan los filtros** (4 de Get on Board, 1 de We Work Remotely; 0 de Remote OK, Remotive y Working Nomads). Dudas de términos: We Work Remotely y Remote OK. Ver la Fase 5. |
| 2026-12-03 | 5 | **Error corregido en Himalayas, anterior al H9:** si una página traía menos de 20 ofertas, la lectura se cortaba sin avisar (32 ofertas en vez de 180). 159 tests en verde. |
| 2026-12-03 | 5 | Abel aprueba **no guardar las descripciones de We Work Remotely** (duda de términos): puntaje preliminar, sin alertas. Pasan 3 en vez de 1, porque el filtro ya no lee el texto. Aprueba también el **merge del H9 a main**. |
| 2026-12-03 | 5 | Abel aprueba que el filtro **lea la descripción de We Work Remotely en el momento, sin guardarla ni mandarla al modelo**. Vuelven a descartarse OKX (chino) y Lithic (EE.UU.): pasan 68, 1 de esa fuente. 160 tests en verde. En la rama; falta el OK para mergear. |
| 2026-12-03 | 5 | **Probar recolección en Actions (log de Abel, con el filtro de We Work Remotely):** las 7 fuentes respondieron sin errores; 337 ofertas → 331 distintas, **75 pasan** (63 Himalayas, 7 LinkedIn, 4 Get on Board, 1 We Work Remotely). Dos errores menores del filtro encontrados, sin corregir: "Jefe(a) de Producto" e "Inglés avanzado o portugués". Falta el OK para mergear y cerrar el H9. |
| 2026-12-03 | 5 | **H9 cerrado** con la aprobación de Abel, con el merge a main incluido. |
| 2026-12-03 | 5 | **Corregidos los dos errores del filtro** (pedido de Abel): "Jefe(a) de Producto" se reconoce como producto, y "Inglés avanzado o portugués" ya no descarta. De 255 ofertas reales comparadas cambian solo las 3 afectadas, que siguen descartadas por otros motivos. 162 tests en verde. En la rama; falta el OK para mergear. |
| 2026-12-03 | 5 | Abel aprueba el **merge a main** de la corrección del filtro. |
| 2026-12-03 | 5 | Abel aprueba arrancar el **H7**. Construido en la rama: workflow **Corrida diaria** (7:53 AR, para evitar la hora pico de GitHub), estado en la rama `estado` con un solo commit, email de error y aviso de fuente caída. Corregidos antes de salir: la cola de puntaje perdía ofertas de LinkedIn sin puntuar, y un lunes fallido perdía el resumen. 172 tests en verde. |
| 2026-12-04 | 5 | Abel aprueba la hora **7:53 AR** y el **merge del H7 a main**: desde ahí el agente corre solo todos los días. |
| 2026-12-04 | 5 | **Primera corrida diaria** (manual, log de Abel): 267 ofertas, 75 pasan, Claude puntuó las 75 en 8 pedidos, 8 alertas enviadas, estado guardado en la rama `estado`. **Get on Board respondió HTTP 403** (el día anterior, desde Actions, respondía; desde una PC, sí). Probable bloqueo de Cloudflare a las IPs de GitHub. En la rama: 2 reintentos con espera, el error dice si bloqueó Cloudflare, y el aviso de fuente caída cuenta desde la primera falla (antes no avisaba una fuente que nunca se leyó bien). 173 tests en verde. |
| 2026-12-04 | 5 | **Fallo forzado** (Abel): la corrida terminó en rojo y **llegó el email de error** (confirmado por Abel). |
| 2026-12-04 | 5 | Abel aprueba el **merge a main** del arreglo de Get on Board. |
| 2026-12-04 | 5 | **Primera opinión de Abel sobre alertas reales (arranque del H8):** las 8 le sirven (8 de 8). En 2 ya se había postulado por LinkedIn: OneClick Data (entrevista, rechazado) y CookUnity (sin respuesta). Pide que las alertas de una misma empresa lleguen juntas, y nota que las ofertas de Himalayas también están en LinkedIn. Ver la Fase 5. |
| 2026-12-04 | 5 | Abel aprueba **un solo email de alertas por día, agrupado por empresa** (HU-10). Construido en la rama; se mergea después de las 3 corridas del H7, para no cambiar el código mientras se prueban. 174 tests en verde. |
| 2026-12-04 | 3 | A partir de su comentario ("ya me postulé por LinkedIn"), Abel aprueba **adelantar el H10 (seguimiento del embudo, HU-13)** para que el H8 pueda medir postulaciones y entrevistas, y elige registrarlo **respondiendo los emails del agente**. Diseño propuesto en la Fase 3 (código por oferta, respuestas leídas de Enviados en solo lectura, embudo en el resumen) y CA2–CA5 propuestos en la Fase 2; falta su OK. |

### Próximo paso

**H7:** ya corre solo desde main. El email de error ya está verificado. Faltan 3 corridas diarias seguidas sin intervención (sábado 5, domingo 6 y lunes 7). En la rama, sin mergear hasta entonces: alertas agrupadas. **H10 (seguimiento):** con el OK de Abel al diseño de la Fase 3, construirlo en la rama. Con eso y su visto bueno se cierra, y sigue el H8 (validación). Pendientes menores: gasto del 3-12 en Anthropic; filtro de idioma (Scarpel Telecom, ruso B2+); evaluar Gemini con el prompt calibrado; diagnosticar GitHub Models (respondió `OK` en vez de JSON).

### Cómo retomar en otro chat

Si el contexto de un chat se agota, abrí uno nuevo y pegá este mensaje:

> Estoy construyendo un agente con Spec Driven Development. Toda la spec y las decisiones están en https://github.com/abellatuf/Agente-Busqueda-Ofertas-Laborales. Leé el README (índice y bitácora) y los archivos de `docs/`, y seguí desde el **Próximo paso** de la bitácora. Trabajamos fase por fase, en español, y no se avanza sin mi aprobación.
