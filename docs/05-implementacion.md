# Fase 5 · Implementación y validación

_Estado: 🔨 En curso — 2026-11-25_

## Cómo correr el proyecto

```bash
npm ci
npm run typecheck   # tipos
npm test            # tests (no usan red ni cuota)
npm run check:conexiones   # prueba Gmail y Gemini (necesita .env o Secrets)
npm run collect            # trae ofertas de las fuentes, las guarda en data/jobs.json y las lista
```

Node 24 ejecuta TypeScript directamente (sin paso de build).

## Avance por hito

| Hito | Estado | Notas |
|---|---|---|
| H0 · Esqueleto y conexiones | ✅ Cerrado el 2026-11-25 | Verificación real OK en Actions |
| H1 · Himalayas | ✅ Construido el 2026-11-25 | 165 ofertas en la corrida real |
| H2 · LinkedIn | ✅ Cerrado el 2026-11-25 | "Probar recolección" OK con el buzón real |
| H3 · Dedupe y filtros duros | ✅ Aprobado por Abel (2026-11-26) | 58 de 168 pasan (Himalayas); 94 tests |
| H4 · Set de evaluación | ✅ Aprobado por Abel (2026-11-26) | 29 casos: 22 aplicaría, 3 no aplicaría, 3 project reales + testigo |
| H5 · Scoring | ✅ Cerrado el 2026-11-27 | |
| H6 · Emails | ✅ Cerrado el 2026-12-03 | Formato aprobado por Abel |
| H9 · Fuentes nuevas | ✅ Cerrado el 2026-12-03 | Verificado en Actions: 75 de 331 pasan; 160 tests |
| H7 · Puesta en marcha | ✅ Cerrado el 2026-12-09 | Email de error verificado; 4 corridas automáticas seguidas (5 al 8 de diciembre), con demora |
| H8 · Validación | 🟡 En curso desde el 2026-12-09 | Dos semanas de uso real |
| H10 · Seguimiento del embudo (adelantado) | ✅ En main desde el 2026-12-09 | 183 tests; falta verificar la lectura real con la primera respuesta de Abel |

## H0 · Esqueleto y conexiones

**Construido:**

| Archivo | Qué hace | HU / RNF |
|---|---|---|
| `package.json`, `tsconfig.json` | TypeScript estricto, ejecutado nativo por Node 24 | RNF-07 |
| `.github/workflows/ci.yml` | Tipos + tests en cada push | RNF-07 |
| `.github/workflows/check-conexiones.yml` | Workflow manual que corre `check:conexiones` con los Secrets | HU-01 |
| `.env.example`, `.gitignore` | Variables documentadas; `.env` y `credentials.json` fuera del repo | RNF-03 |
| `config/perfil.md` | Perfil para el modelo, **sin nombre, email, teléfono ni links** | RNF-03, HU-07 CA3 |
| `config/criterios.ts` | Umbrales, horario 8–19 AR, roles, salario mínimo | HU-06, HU-07, HU-09 |
| `src/env.ts` | Lee y valida variables; nunca imprime secretos | RNF-03 |
| `src/email/imap.ts` | Abre el buzón en **solo lectura** y cuenta alertas de LinkedIn (busca la carpeta "Todos" por atributo, en cualquier idioma) | HU-02 CA3 |
| `src/email/smtp.ts` | Envío **solo a la propia cuenta** (la API no acepta destinatario) | RNF-03 c |
| `src/llm/gemini.ts` | Cliente mínimo de Gemini; clave en header, 429 explicado como cuota | RNF-02 |
| `src/check-conexiones.ts` | Prueba IMAP, Gemini (1 pedido) y SMTP (email de prueba a sí mismo) | HU-01 |

**Tests (14, sin red):** validación de variables; SMTP siempre a la propia cuenta; Gemini (header, 429, respuesta vacía); el perfil no tiene emails, teléfonos ni links.

**Para cerrar el H0:**
1. ~~Mergear `h0-esqueleto` a `main`~~ ✅
2. ~~GitHub → **Actions → Verificar conexiones → Run workflow**~~ ✅ OK (2026-11-25).
3. ~~Revisar el log con ✅ en las tres conexiones~~ ✅. GitHub avisó que `checkout@v4` y `setup-node@v4` usan Node 20 (deprecado): se pasan a `@v5`.
4. ~~Anotar el límite de Gemini~~ ✅ 20 RPD, 5 RPM, 250K TPM.
5. ~~Afinar `config/perfil.md`~~ ✅ con la entrevista de preferencias (Abel puede revisarlo cuando quiera).

## H1 · Himalayas

**Construido:**

| Archivo | Qué hace | HU / RNF |
|---|---|---|
| `src/job.ts` | Esquema `Job`; id = hash(empresa + título normalizados); HTML de la descripción → texto plano | Fase 3 |
| `src/collectors/himalayas.ts` | API pública de búsqueda (`country=AR`, solo ofertas elegibles desde Argentina), una búsqueda por cada término de `criterios.busquedas`, de a 20 por página, tope de 10 páginas, 1 s de pausa entre pedidos. Si un pedido falla, informa el error y sigue con lo ya traído | HU-03, RNF-05 |
| `src/state/store.ts` | `data/jobs.json`: cada oferta con `firstSeenAt` / `lastSeenAt`; escritura atómica (archivo temporal + renombrar); si el archivo está corrupto, falla en lugar de pisarlo | HU-11 CA3, RNF-06 |
| `src/collect.ts` | `npm run collect`: corre las fuentes, suma al estado y lista las ofertas (🆕 = nueva) | HU-03 |

**Tests (27, sin red):** conversión de la respuesta grabada (`test/fixtures/himalayas-busqueda.json`), paginación y tope, sin duplicados entre búsquedas, API caída o error de red sin cortar la corrida, pausa entre pedidos, id estable ante acentos y mayúsculas, estado nuevo/visto, guardado y carga, archivo corrupto.

**Corrida real (2026-11-25):** 166 resultados, **165 ofertas distintas** (una estaba publicada dos veces), en 10 pedidos.
- Por título: 92 de PM, 9 de PO y 64 "otros" (Product Marketing, Product Support Engineer, Director/VP de Producto, pasantías…). **El H3 tiene que filtrar por familia de rol.**
- Seniority: 67 Senior, 38 Mid-level, 30 Manager, 8 Director, 5 Entry-level, resto combinados.
- 32 publican salario; 16 no tienen restricción de país.
- `data/jobs.json` no se sube con el código: desde el H7 vive en la rama `estado`.

## H2 · LinkedIn

**Construido:**

| Archivo | Qué hace | HU / RNF |
|---|---|---|
| `src/email/imap.ts` → `leerAlertasLinkedIn` | Busca en "Todos" los emails de los dos remitentes de LinkedIn desde una fecha, con el buzón en **solo lectura** (EXAMINE) y el contenido pedido con **BODY.PEEK** (no se marca nada como leído). Tope de 50 emails por corrida | HU-02, RNF-03 b |
| `src/collectors/linkedin.ts` | Parser: usa los links a `/jobs/view/<id>`; el primer texto es el título y el siguiente "Empresa · Ubicación (Modalidad)". Saca también el salario cuando viene. Link limpio, sin parámetros de seguimiento | HU-02, RNF-04 |
| `src/collect.ts` | Suma LinkedIn. Lee desde un día antes de la última lectura exitosa (14 días la primera vez). Si faltan las variables de Gmail, LinkedIn falla con un mensaje claro y Himalayas sigue | RNF-05 |
| `scripts/anonimizar-alerta.ts` | Convierte un `.eml` descargado de Gmail en un caso de prueba: saca nombre, emails, imágenes de seguimiento, parámetros de los links y el pie "dirigido a…" | RNF-03 |
| `.github/workflows/recolectar.yml` | Workflow manual **"Probar recolección"**: corre `npm run collect` con los Secrets y lista las ofertas en el log | HU-02 |

**Casos de prueba:** 3 emails reales anonimizados en `test/fixtures/linkedin/` (alerta de Argentina, alerta recién creada de PM en América Latina y recomendaciones "En remoto", que tienen otro HTML). Un test verifica que no tengan emails personales, links con parámetros, imágenes ni el pie con el nombre.

**Tests (37, sin red).**

**Hallazgos de los emails:**
- Los emails traen la **modalidad** ("En remoto", "Híbrido") en la línea de empresa, aunque la versión de texto plano no la tiene: por eso se parsea el HTML. Se agregan `location` y `workplace` al esquema `Job`.
- Las recomendaciones de LinkedIn (`jobs-noreply`) incluyen ofertas de EE.UU. y de roles que no son de producto (consultoría): los filtros duros del H3 las tienen que sacar.
- Sin descripción, el puntaje de estas ofertas es **preliminar** (HU-07).

**Para cerrar el H2:**
1. ~~Mergear a `main`~~ ✅
2. ~~Abel corre **Actions → Probar recolección**~~ ✅ OK (2026-11-25).
3. Que las alertas sin leer sigan sin leer lo garantiza el código (EXAMINE + BODY.PEEK); Abel lo puede confirmar a simple vista en Gmail.

## H3 · Dedupe y filtros duros

**Construido:**

| Archivo | Qué hace | HU / RNF |
|---|---|---|
| `src/pipeline/dedupe.ts` | Une la misma oferta de distintas fuentes (empresa + título normalizados). Se queda con la versión más completa (la que trae descripción), completa los campos que falten y guarda los otros links en `alsoAt` | HU-05 CA1 |
| `src/pipeline/hard-filters.ts` | Filtros duros determinísticos. Cada descarte guarda su motivo y cada advertencia su texto. **Solo descarta ante evidencia clara**: lo dudoso pasa con advertencia | HU-06, RNF-06 |
| `config/criterios.ts` → `familiaDeRol` | Títulos que cuentan como producto (`incluye`) y los que no (`excluye`: Product Marketing, Designer, Support, Engineer, Specialist, Control) | HU-06 CA3 |
| `src/collect.ts` | Recolecta todo, unifica, filtra y lista **pasan** (con advertencias) y **descartadas** (con motivo), más un resumen por motivo. El resultado queda en `data/jobs.json` | HU-05, HU-06 |

**Reglas:**

| Regla | Descarta | Pasa con advertencia |
|---|---|---|
| Familia de rol | Título sin rol de producto; Project Manager, PMO, Delivery Manager o Scrum Master como rol principal | Título mixto (ej.: "Product Owner / Scrum Master") |
| Modalidad | Días fijos de oficina; presencial (en la descripción o en la etiqueta) | Híbrido flexible o sin detalle; etiqueta remoto contra descripción híbrida (caso Pomelo); LinkedIn sin modalidad publicada |
| Elegibilidad | Exige residir o trabajar legalmente en un país que no es Argentina ni LATAM; ciudadanía de EE.UU.; restricciones de país o de huso de la fuente sin Argentina; híbrido o presencial en otro país | Solo lo **prefiere** (caso OKX); LinkedIn remoto publicado para otro país |
| Horario | Jornada fuera de 8–19 AR por más de 1 h; N horas de solapamiento que no entran | Jornada que se pasa ≤ 1 h; horario **ocasional** o preferido; varias zonas ("EST/MST", vale la mejor); solapamiento sin cantidad (caso OneClick Code) |

Los husos se calculan con la fecha real de la oferta, así que el horario de verano de EE.UU. y Europa se tiene en cuenta.

**Tests (83, sin red):** cada regla con casos que pasan y que se descartan, incluidos Pomelo, OneClick Code, OKX y Avam.

**Corrida real (2026-11-25, Himalayas):** 165 ofertas → **59 pasan** (5 con advertencias) y **106 se descartan**: 103 por no ser de producto (la búsqueda de Himalayas trae marketing, ventas, soporte, ingeniería) y 3 por ser de Project Manager.
- Primera pasada: 2 descartes injustos que se corrigieron: **Avam** ("EST/MST hours if needed": ocasional y con dos zonas) y **OKX** ("prioritising applicants with right to work in Singapore": preferencia, no exigencia). También se sumaron títulos que quedaban afuera: Product Discovery Manager, "PO …", Director/VP of Products, Product Associate.
- **Emails de LinkedIn (3 casos de prueba):** de 18 ofertas pasan 12. 9 pasan con "publicada para <otro país>: confirmar si contrata desde Argentina" (Brasil, Colombia, EE.UU.).

**Revisión de Abel, corrida del 2026-11-25 (Himalayas + LinkedIn):** 172 ofertas (166 + 6) → **66 pasan** y 106 se descartan (103 por no ser de producto, 3 por Project Manager). No aparecieron descartes injustos claros. Ajustes:
- LinkedIn: las 6 ofertas salían "modalidad no publicada" aunque el título dijera "100% Remote" o "(Remoto)". Ahora la modalidad se toma **del título** cuando la tarjeta no la trae (`modalidadDelTitulo`).
- El log muestra cuántos emails de alertas se leyeron. Solo salieron 6 ofertas de LinkedIn, menos de las que había en los emails de ejemplo: hay que ver si se leyeron todos.
- El resumen de motivos agrupa bien "rol excluido (project manager)" y "horario fuera de 8–19".
- Casos para que decida Abel: "Product Engineer (PM)" y "Product Operations Manager" (hoy se descartan); pasantías ("Product Manager Intern") e idioma ruso excluyente (hoy pasan y las puntuaría el modelo).

**Tests:** 84.

**Decisiones de Abel (2026-11-26) y ajustes:**
- Product Engineer y Product Operations quedan afuera (no tiene el perfil técnico de Product Engineer; Product Operations hoy no le interesa).
- **Pasantías y medio tiempo se descartan**: busca tiempo completo.
- **Idioma excluyente que no sea inglés ni español se descarta** (antes el portugués excluyente solo topeaba el score). Deseable o "plus" no descarta, y "Spanish and/or Portuguese" tampoco.
- LinkedIn remoto publicado para otro país: sigue pasando con advertencia; lo quiere ver si puede trabajar desde Argentina.
- Por qué salieron solo 6 ofertas de LinkedIn: Abel había borrado los emails de ejemplo. El agente lee "Todos" (archivados incluidos), pero no la papelera.
- Corrida local de Himalayas con las reglas nuevas: 168 → **58 pasan**. Descartes nuevos: 2 pasantías (Sezzle), 1 medio tiempo (Future Group: "part-time role… alongside your current role") y 2 por ruso (Keepgo). En la primera pasada OKX salía descartada por "Spanish and/or Portuguese"; se corrigió.

**Tests:** 94.

**Cierre:** Abel aprobó el H3 el 2026-11-26. Las ofertas remotas de LinkedIn publicadas para otro país siguen pasando con advertencia.

## H4 · Set de evaluación

_Arrancado el 2026-11-26 con la aprobación de Abel._

| Archivo | Qué hace | HU |
|---|---|---|
| `evals/dataset.json` | 22 casos. Cada uno guarda la oferta completa (las ofertas se despublican), su origen y la etiqueta de Abel: `aplicaria`, `no_aplicaria`, `project` o `null` (falta etiquetar) | HU-12 CA1 |
| `evals/etiquetado.md` | Hoja para que Abel etiquete: resumen propio de cada oferta, link y señales de proyecto o de producto que se ven en el texto | HU-12 CA1 |
| `src/evals/dataset.ts` | Tipos, carga, validación de forma y `pendientes()`: lo que falta para cerrar el H4 | HU-12 |
| `npm run eval:estado` | Cuántos casos hay por etiqueta y qué falta | HU-12 CA3 |

**Cómo se eligieron:** 20 de las 58 ofertas de Himalayas que pasan los filtros duros, para que haya de todo. Se contaron en cada descripción palabras de proyecto (plazos, presupuesto, alcance, dependencias, UAT, coordinación) y de producto (discovery, experimentos, outcomes, OKRs); se tomaron las que más señales de proyecto tenían, las que más señales de producto tenían y algunos casos de borde (rol secundario, Director, consultora, dominio muy específico). Se suman Pomelo (resumen propio, porque la vista pública da 404) y el caso testigo.

- La oferta 18 (Platform Product Owner, publicada en Himalayas como "OneClick Data, Inc.") es la misma de OneClick Code a la que Abel aplicó por LinkedIn: queda etiquetada **aplicaría**. Como el nombre de la empresa cambia entre fuentes, el dedupe no las une.
- Customertimes (5) arranca al **~50%** de dedicación: el filtro de medio tiempo no lo detecta, porque no dice "part-time".

**Tests (97):** forma del dataset, y que ninguna oferta etiquetada **aplicaría** se pierda en los filtros duros (HU-12 CA2 a nivel filtro; el puntaje se prueba en el H5).

**Etiquetas de Abel (2026-11-26):** 18 aplicaría, 2 no aplicaría (5 Customertimes y 20 OPSWAT Director) y 1 project (1 LURECRUITER: pide manejar presupuesto y plazos; "si no tuviera nada mejor, la aceptaría"). Ninguna de las que aplicaría se pierde en los filtros duros.

**Hallazgos:**
- El criterio de Abel para `project` es más estricto que las señales de texto: ofertas de pura coordinación y UAT (4 Lifted, 7 Nearshore, 17 Enumerate) las aplicaría.
- "Project" y "aplicaría" no son excluyentes: la 1 es project, pero la aceptaría si no hay nada mejor.
- Solo hay 1 `project` real de los 3 que pide HU-12 CA1.

**Segunda tanda (2026-11-26):** se buscaron en Himalayas ofertas que hablen de presupuesto, plazos o PMP (143 revisadas, 5 lo dicen claramente). Abel etiquetó **project** a WRS Health (22: el puesto es "Product Discovery & Project Manager" y lo evalúan por cumplir hitos) y **aplicaría** a las otras 4. Que una oferta mencione presupuesto no alcanza: tiene que ser el centro del rol.

**Caso testigo reconstruido (27):** Product Owner en una empresa de servicios de software del sector finanzas (anonimizada). La publicación solo pedía agilismo, gestión E2E de cambios y stakeholders; lo de proyecto apareció en las entrevistas: el rol era tomar requerimientos de clientes corporativos a pedido y tratar cada uno como un proyecto; ante la pregunta por discovery, respondieron con "una tarde de ideación"; lo bajaron a Semi-Senior "por cantidad de proyectos"; la oferta fue ARS 3.500.000 brutos. La descripción reconstruida junta la publicación con lo que contaron en las entrevistas. Las notas completas quedaron en el caso.

**Nueva señal (resta):** implementar o configurar un producto enlatado de terceros (Salesforce, SAP…). Es el motivo del "no aplicaría" de Customertimes (5).

**Corrida con LinkedIn (2026-11-26):** 6 emails de alertas → 19 ofertas; 188 recolectadas → 186 distintas; **72 pasan**. Se agregó "Jefe de Producto" a la familia de rol (Sodimac quedaba descartada por no ser de producto).

**Tercera tanda (LinkedIn):** de 4 candidatas, Abel marcó **project** a Keppri (27: staffing para un banco, producto y proyecto, cumplimiento de hitos) y **no aplicaría** a BYMA (28: híbrido en Buenos Aires). Pegó las dos descripciones; se guardaron como resumen propio.
- BYMA muestra un límite de LinkedIn: el email no traía la modalidad, así que pasó con "modalidad no publicada". Con la descripción, el filtro da "híbrido: confirmar si admite 100% remoto desde Tandil" y pasa (es híbrido flexible, sin días fijos). El H5 tiene que bajarle el puntaje.

**Resultado:** 29 casos (22 aplicaría, 3 no aplicaría, 3 `project` reales y el caso testigo). `npm run eval:estado`: ✅ completo (HU-12 CA1).

**Qué tiene que lograr el H5 con este set:** las 22 aplicaría con score ≥ 70 (HU-12 CA2); las 3 project reales y el testigo con `roleType = project` o `mixed` (HU-08 CA2, ajustado el 2026-11-26); LURECRUITER (1), project que Abel igual aceptaría, con advertencia y sin desaparecer.

## H5 · Scoring

_Arrancado el 2026-11-26 con la aprobación de Abel._

| Archivo | Qué hace | HU / RNF |
|---|---|---|
| `src/llm/tipos.ts` | Interfaz `Proveedor` (nombre, modelo, pausa, presupuesto diario, tamaño de lote) y `LlmError` (429 = cuota; 401/403/404/413 = configuración) | RNF-02 |
| `src/llm/gemini.ts` | Proveedor principal: JSON con esquema (`responseSchema`), 15 pedidos/día, uno cada 15 s, lotes de 10 | RNF-02 |
| `src/llm/openai-compatible.ts` | Respaldos GitHub Models (`openai/gpt-4.1-mini`, 100 pedidos/día, lotes de 4) y Groq (`openai/gpt-oss-120b`, 40 pedidos/día, lotes de 3, uno por minuto). Modelos configurables con `GH_MODELS_MODEL` y `GROQ_MODEL` | RNF-02 |
| `src/llm/cadena.ts` | Cadena Gemini → GitHub Models → Groq: 429 o configuración → pasa al siguiente; otro error o JSON inválido → un reintento y después el siguiente. Cuenta los pedidos por día (hora Argentina) | RNF-02 |
| `src/pipeline/scoring.ts` | Prompt (perfil + señales + rúbrica + regla de project), esquema, validación del JSON, reglas determinísticas y `puntuarOfertas` con cola | HU-07, HU-08 |
| `scripts/eval.ts` → `npm run eval` | Corre el scoring sobre el set y lo compara con las etiquetas. `-- --solo groq` usa un solo proveedor, para comparar modelos | HU-12 CA2–CA3 |
| `.github/workflows/evaluar.yml` | Workflow manual **Evaluar scoring**, con selector de proveedor | HU-12 CA3 |
| `src/collect.ts` | Con `--puntuar` (casilla en **Probar recolección**) puntúa las que pasan y no tienen puntaje; guarda el puntaje y el uso diario en el estado | HU-07, RNF-02 |

**Decisiones del prompt, tomadas del set de evaluación:**
- "Project" es que el centro del rol sea cumplir alcance, plazos, presupuesto e hitos, o tomar pedidos de clientes como proyectos. Coordinar, escribir historias o hacer UAT no alcanza (Lifted, Nearshore y Enumerate eran "aplicaría").
- Ante la duda entre 65 y 75 en un rol de producto viable, 70 o más: Abel aplica a la mayoría de los PM/PO remotos aunque el dominio sea nuevo.
- Híbrido de una empresa local atada a una oficina lejos de Tandil → resta fuerte (BYMA); híbrido en una empresa internacional con muchos países → resta poco (Diffco, Jeeves eran "aplicaría").

**Tests (118, sin red):** cadena (429, reintentos, presupuesto por día en hora Argentina, pausas), clientes (headers, JSON con esquema), validación, reglas determinísticas y lotes por proveedor.

**Pendiente:** correr **Evaluar scoring** con los modelos reales (solo en Actions: las claves no están en la máquina de Abel) y ajustar el prompt hasta aprobar.

### Primera corrida de la evaluación (2026-11-26) y ajustes

- **Gemini** respondió 503 ("high demand") en todos los lotes y **GitHub Models** devolvió un cuerpo `OK` en vez de JSON: todo lo evaluó **Groq**, que recibe solo 2.000 caracteres por oferta. 9 fallas: 6 falsos negativos (55–68) y 3 project que salieron mixed.
- **Cadena:** un 5xx o una caída de red espera 20 s, reintenta y no gasta presupuesto. Un 200 que no es JSON es error de configuración (el mensaje muestra el content-type para diagnosticar). Un proveedor que falla dos veces seguidas queda fuera por la corrida, en vez de gastar 2 pedidos en cada lote.
- **Mixto (decisión de Abel):** aviso "rol mixto producto/proyecto" sin tope. La evaluación acepta project o mixed para las etiquetadas project (HU-08 CA2–CA3 ajustados).
- **Prompt:** las señales que restan pesan ~5 puntos y solas no bajan de 70 (consultora, empresa grande, Product Analyst, PO de ejecución); el enlatado va a 40–69 solo si el rol es implementarlo para clientes; no se resta por las advertencias del filtro ya evaluadas; "por qué aplicar" en segunda persona.

### Segunda corrida (2026-11-26, solo Gemini)

- La cadena funcionó: un 503, espera, reintento y los 29 casos evaluados con **3 pedidos** de Gemini.
- Project: los 4 detectados (Keppri y el testigo como project; WRS Health y LURECRUITER como mixto). BYMA, OPSWAT y Customertimes quedaron entre 48 y 52, debajo de las buenas.
- 5 falsos negativos (52–68) con la misma causa: el modelo bajaba de 70 por **requisitos que Abel no cumple del todo** (4+ años en biotecnología en Avam, Microsoft Dynamics excluyente en Talent Connect, 10+ años en Infinite Lambda, 1–3 años en Enumerate) y por ser Product Analyst (Bluelight).
- **Ajuste del prompt:** años, dominio o herramienta que no cumple restan ~5 puntos y no bajan de 70 a un rol de producto viable; se muestran en redFlags. A 40–69 solo van la jerarquía Director/VP o un título junior/trainee, no los años.

### Tercera corrida (2026-11-26, solo Gemini)

- Gemini respondió 503 dos veces seguidas (20 s de espera) y quedó fuera: 0 casos evaluados, el prompt no se midió.
- **Ajuste de la cadena:** ante saturación, hasta 4 reintentos con esperas de 20, 40, 80 y 160 s (~5 min) antes de pasar al siguiente proveedor; siguen sin gastar presupuesto. Un error al validar la respuesta cuenta como falla (un reintento), nunca como saturación.

### Cuarta corrida (2026-11-26, solo Gemini)

- Tres 503 con esperas, el lote 1 evaluado y después **429: cuota diaria agotada** (límite real: 20 pedidos por día). **Google cuenta los 503 para la cuota:** entre las cuatro corridas del día se usaron los 20. El cálculo de "no gasta presupuesto" estaba mal.
- **Ajuste de la cadena:** el 5xx cuenta para el presupuesto; solo la caída de red no. Esperas de 30, 60 y 120 s: como mucho 4 pedidos por lote antes de pasar al siguiente proveedor.
- Lote 1 (10 ofertas): 8 bien; Infinite Lambda (65) y Talent Connect (55) siguen debajo de 70 por acumular varias restas chicas. **Ajuste del prompt:** las restas no se acumulan por debajo de 70.

### Quinta corrida (2026-11-27, solo Gemini): 27 de 29

- Un 503, 30 s de espera, y los 29 casos evaluados con **4 pedidos**.
- 20 de 22 "aplicaría" con 70 o más; las 4 project detectadas (Keppri y el testigo como project, WRS Health y LURECRUITER como mixto); BYMA, OPSWAT y Customertimes entre 52 y 55, debajo de todas las aplicaría.
- Infinite Lambda (65) y Talent Connect (58) resistieron dos ajustes del prompt. Un tercero habría tenido que nombrarlas: aprobaría la evaluación sin mejorar el criterio para ofertas nuevas.
- **Decisión de Abel:** son dudosas aceptables (las tomaría si no hubiera nada mejor, como LURECRUITER). En el set llevan `scoreMinimo: 55`; la evaluación acepta desde ese piso (HU-12 CA2 ajustado).

**H5 cerrado el 2026-11-27** con la aprobación de Abel. Criterio de salida: `npm run eval` con Gemini aprueba (HU-12 CA2 y HU-08 CA2 ajustados) y el consumo queda en 4 de 15 pedidos.
Pendientes menores, sin bloquear: GitHub Models devolvió `OK` en vez de JSON (ahora sale como error de configuración con el content-type, para diagnosticarlo); el modelo a veces repite avisos del filtro (ej.: el horario de Lifted).

## H6 · Emails

_Arrancado el 2026-11-27 con la aprobación de Abel._

| Archivo | Qué hace | HU / RNF |
|---|---|---|
| `src/email/templates.ts` | Resumen semanal, alerta inmediata y error, en HTML (estilos en línea, para Gmail) y texto plano. Cada oferta muestra score, título, empresa, ubicación, fuente, señales, avisos, "por qué aplicar" y link; el puntaje preliminar va con "?" y una nota | HU-09 CA2, HU-10, HU-11 CA2 |
| `src/pipeline/seleccion.ts` | Resumen: hasta 10 con score ≥ 70, ordenadas, vistas en la última semana y no enviadas antes. Alerta: ≥ 90, no preliminar, una sola vez (y queda para el resumen) | HU-09 CA1, CA3; HU-10 |
| `src/digest.ts` → `npm run digest` | `--preview` escribe `preview/*.html` sin enviar (`--ejemplo` usa 6 ofertas del set de evaluación con los puntajes de la quinta corrida); `--prueba` envía un resumen y una alerta marcados [Prueba]; `--alertas` y `--resumen` son los envíos reales del H7 | HU-09, HU-10 |
| `src/env.ts` | `leerEnvGmail`: `digest` solo necesita Gmail | RNF-03 |
| `.github/workflows/probar-emails.yml` | Workflow manual **Probar emails**: recolecta, puntúa y te envía la prueba | H6 |

El envío sigue pasando por `smtp.ts`, que no acepta destinatario: todo va a tu propia cuenta (RNF-03).

**Tests (133):** selección (umbral, top 10, filtro, semana, sin repetir, alerta no preliminar que igual va al resumen), plantillas (campos de HU-09 CA2, sin ofertas no hay resumen, avisos sin repetir, HTML escapado y links solo http(s), 10 ofertas en ≤ 15 min, asuntos, email de error) y el estado de ejemplo.

### H6 · Proveedores pagos para comparar (2026-11-30)

La primera corrida de **Probar emails** tardó ~29 min: Gemini puntuó 4 lotes (40 ofertas), se saturó en el 5 y **Groq** puntuó 54 de 94 ofertas a 3 por pedido con 60 s de pausa (y solo 2.000 caracteres de cada una). El resumen de prueba llegó. Abel pide comparar dos modelos pagos con el set de evaluación antes de elegir uno.

| Archivo | Qué hace |
|---|---|
| `src/llm/anthropic.ts` | Claude (`claude-haiku-5-5` por defecto, `ANTHROPIC_MODEL`) con el SDK oficial: salida estructurada con el esquema (cerrado con `additionalProperties: false`), esfuerzo `medium`, sin reintentos del SDK (los maneja la cadena). 529 → saturado; 429 → cuota; rechazo → error |
| `src/llm/openai-compatible.ts` | `crearProveedorOpenAI` (`gpt-6-luna` por defecto, `OPENAI_MODEL`): mismo cliente, sin `temperature`, lotes de 10 con 6.000 caracteres |
| `src/llm/proveedores.ts` · `src/env.ts` | Si hay `ANTHROPIC_API_KEY` u `OPENAI_API_KEY`, esos proveedores van primero |
| `.github/workflows/evaluar.yml` | Opciones `anthropic` y `openai`, con sus secretos. Los workflows de recolección todavía no los reciben |
| `probar-emails.yml` · `recolectar.yml` | `timeout-minutes: 40` |

**Tests (139).**

**Primera corrida del eval con Claude Haiku 5.5 (2026-12-02): 28 de 29, 3 pedidos, sin saturación.**
- Falla Talent Connect: 52 (piso 55). Gemini le había dado 58; con los criterios actuales, la quinta corrida de Gemini habría dado 29 de 29 (los pisos se fijaron mirando esos puntajes).
- **El máximo fue 88:** ninguna oferta llega a 90, así que no saldría ninguna alerta inmediata. Gemini había dado 96 a Turno y 95 a Alpaca.
- A favor: detectó que Nomina pide "Located in US or Europe", que el filtro duro no detecta.
- En contra: en Tires-Easy le atribuye al candidato un perfil "ex-founder" que no está en el perfil, y en Maxana dice que no tiene experiencia directa en pagos (tiene CEDIP, eCheq y middleware de pagos).

**Calibración (2026-12-02, aprobada por Abel; falta repetir el eval).** El prompt lo comparten todos los modelos, así que también conviene repetirlo con Gemini.
- Franja 90–100: si se cumplen las cuatro condiciones (producto real, dominio o tipo de producto fuerte, remoto, seniority), el puntaje arranca en 95. El umbral de alerta sigue en 90.
- No restan: salario alto, título universitario afín, herramienta reemplazable por otra que ya usa.
- El modelo usa solo lo que dice el perfil, y no le niega a Abel la experiencia en pagos.
- Filtro: un requisito suelto como "- Located in US or Europe" agrega una advertencia, sin descartar, porque Nomina está etiquetada "aplicaría" y la publicación acepta Argentina. En el set solo la recibe Nomina.
- El test de Claude ahora exige el header exacto (`Authorization: Bearer`); antes aceptaba cualquiera que contuviera la clave.
- Talent Connect no se tocó: ajustar el prompt para un solo caso sería sobreajustar.

**Segunda corrida con Claude Haiku 5.5, ya calibrado (2026-12-02): 29 de 29, 3 pedidos, sin saturación.**
- Turno y ASAPP quedan en 90 justo; Alpaca en 88 (antes 87). La calibración mueve poco la franja alta: las alertas van a ser pocas y sensibles a la variación entre corridas.
- Separación: la "aplicaría" más baja tiene 70 y la "no_aplicaria" más alta, 52.
- Talent Connect pasó de 52 a 72 sin una regla propia, así que los puntajes pueden variar bastante (por la calibración o por la corrida).
- Ya no aparecen el "ex-founder" ni el "sin experiencia en pagos". Siguen las atribuciones que no están en el perfil: "marketplaces" en Turno y "reporting para clientes de un banco" en ASAPP.
- **Gemini no se pudo evaluar:** cuatro 503 seguidos. El prompt calibrado no está probado con Gemini.

**Corrección en `ajustar` (HU-08 CA3):** el aviso "rol mixto producto/proyecto" no se agregaba si otro aviso mencionaba la palabra "proyecto" (LURECRUITER, WRS Health, Diffco). Ahora solo se omite si ya dice "rol mixto"; lo mismo con "posible rol de proyecto".

**Claude pasa a ser el principal (2026-12-02, aprobado por Abel).** `probar-emails.yml` y `recolectar.yml` reciben `ANTHROPIC_API_KEY`. Se ajustan RNF-01 (costo mínimo, ya no $0) y RNF-02.

### H6 · Ofertas que ya no aceptan solicitudes (2026-12-02)

En el segundo email de prueba, JustBacked (LinkedIn) ya no aceptaba solicitudes. LinkedIn no lo informa en las alertas y no se lee su web (RNF-04). Abel decide **avisar, no excluir** (HU-09 CA5):
- `templates.ts`: `antiguedad` muestra la fecha y los días; ⚠️ desde los 7 días en LinkedIn. Sale en el resumen, las alertas y las pruebas.
- `seleccion.ts`: las de LinkedIn ya no tienen límite de días. Antes se usaba la fecha de la corrida, no la de la alerta.
- `store.ts`: si la misma publicación vuelve en otra alerta, se conserva la primera fecha.
- **Himalayas (aprobado por Abel el 2026-12-02, HU-09 CA6):** `expiryDate` se guarda en `Job.expiresAt` y las vencidas no van en ningún email. Las que no vinieron en la última lectura sin errores llevan un aviso, no se excluyen: la búsqueda tiene un tope de páginas. Las guardadas antes de este cambio no tienen vencimiento hasta la próxima lectura.

**Primera corrida real completa con Claude Haiku 5.5 (log de Abel, 2026-12-02).** 260 ofertas distintas: 118 pasan los filtros y 142 se descartan. Claude puntuó las 118 en 12 lotes, sin respaldos y sin dejar cola. Duró 6 min 19 s según Abel (la corrida anterior, con capas gratuitas, 29 min). Gasto: la consola de Anthropic muestra USD 0,10 con fecha 2-12 (todo el consumo de esa fecha, no necesariamente una sola corrida).

| Puntaje | Total | Con descripción | Preliminares (LinkedIn) |
|---|---|---|---|
| ≥ 90 | 8 | 4 | 4 |
| ≥ 85 | 32 | 18 | 14 |
| ≥ 80 | 54 | 33 | 21 |
| ≥ 70 | 98 | 48 | 50 |

- **Umbral de alerta:** con 90 saldrían 4 alertas (Alpaca ×3 y ASAPP); las preliminares no alertan. Con 85 serían 18. Queda en 90 (OK de Abel, 2026-12-02).
- **Resumen:** 98 ofertas superan 70 y entran 10 por semana: define el orden, no el umbral. Las de LinkedIn no enviadas siguen compitiendo las semanas siguientes.
- **Preliminares arriba:** 4 de las 8 más altas son de LinkedIn sin descripción, entre ellas JustBacked (94), que ya no aceptaba solicitudes.
- **Filtro de idioma:** Scarpel Telecom exige ruso B2+ y pasó el filtro duro; el modelo la dejó en 30. Pendiente menor.

**H6 cerrado el 2026-12-03:** Abel aprobó el formato de los emails.

## H9 · Fuentes nuevas

Aprobado por Abel el 2026-12-03. Ninguna fuente usa claves: no hay secretos nuevos. Si una falla, la corrida sigue con las demás (RNF-05).

**Prueba en vivo (2026-12-03).** "Con título de producto" es un filtro amplio previo; "pasan" son las que superan los filtros duros.

| Fuente | Publicadas | Con título de producto | Pasan |
|---|---|---|---|
| Get on Board | 118 | 65 | 4 |
| We Work Remotely | 139 | 70 | 1 |
| Remote OK | 100 | 11 | 0 (EE.UU. o Canadá) |
| Remotive | 15 | 0 | 0 |
| Working Nomads | 39 | 0 | 0 |

El rendimiento es bajo: 5 ofertas nuevas sobre 68 que pasan en total (las otras 63, de Himalayas; LinkedIn no se leyó en esta prueba local por falta de credenciales).

**Código**
- `src/collectors/comun.ts`: pedido HTTP, filtro de títulos, conversión con errores por oferta. Un recolector por fuente en la misma carpeta.
- `src/fuentes.ts`: nombre visible de cada fuente; los emails la nombran junto a cada oferta, con link.
- `dedupe.ts`: si la misma oferta está en dos fuentes y una dice que acepta Argentina, alcanza (caso Customer.io: Himalayas incluye Argentina, We Work Remotely dice "North America Only").
- `seleccion.ts`: el aviso "ya no aparece" vale para Himalayas, Remotive y Get on Board. Las de Get on Board que ya no aparecen, o no se vieron en 24 h, **se excluyen** de los emails, como piden sus términos.

**Decisiones mías, que Abel puede cambiar**
- **Remote OK sin descripción:** su robots.txt declara `use=reference`, así que no se guarda ni se envía la descripción al modelo; el puntaje es preliminar.
- **We Work Remotely:** el lugar real sale del país o de "Headquarters" cuando menciona remoto; la etiqueta de región sola no alcanza.
- **Get on Board:** se excluye lo que desaparece (arriba).

**Términos de We Work Remotely (resuelto el 2026-12-03).** La [página del RSS](https://weworkremotely.com/remote-job-rss-feed) permite usar el feed con links atribuidos. Los [términos de su API](https://weworkremotely.com/api-terms-and-guidelines), que es otro acceso, prohíben almacenar datos y armar servicios de búsqueda de empleo; no dicen si alcanzan al RSS. Importa para el H7, cuando el estado con descripciones se guarde en el repo privado.
**Decisión de Abel (2026-12-03):** no se guardan ni se mandan al modelo sus descripciones. El puntaje es preliminar y esas ofertas no generan alertas. Efecto en vivo: pasan 3 en vez de 1 (70 en total en lugar de 68). Se suman OKX (Senior Product Director) y Lithic (Staff PM, Privacy), que antes se descartaban por la descripción. La tabla de arriba es anterior a este cambio.

**Ajuste (2026-12-03, aprobado por Abel):** los filtros duros leen la descripción en el momento y la descartan. Viaja aparte de la oferta (`textosSoloParaFiltrar`), así que no llega al estado ni al modelo. Solo puede descartar, y el motivo queda sin citas ("exige estar o trabajar legalmente en United States (según la descripción)"). No agrega advertencias, porque esas llegan al modelo: un horario dudoso no se avisa en esta fuente. Si la oferta trae descripción de otra fuente, vale esa. En vivo: 68 pasan, 1 de We Work Remotely; 0 descripciones guardadas en 67 ofertas. Sigue abierta la duda de si los términos de su API, que también prohíben armar buscadores de empleo, alcanzan al RSS.

**Error corregido en Himalayas (anterior al H9).** El recolector tomaba una página con menos de 20 ofertas como la última. El 2026-12-03 la primera página de "Product Manager" trajo 19 de un total de 175 y la lectura terminó con 32 ofertas, sin error. Como contaba como lectura completa, las demás guardadas se habrían marcado "ya no aparece". Ahora corta solo con una página vacía o al cubrir el total. Verificado en vivo: 180 ofertas.

**Verificación en Actions (log de Abel, 2026-12-03, sin puntuar).** Las 7 fuentes respondieron sin errores. Himalayas 180, Get on Board 65, We Work Remotely 70, Remote OK 11, LinkedIn 11 (3 emails), Remotive y Working Nomads 0. Total: 337 → 331 distintas; 75 pasan y 256 se descartan. OKX (Product Director) y Lithic se descartan con el motivo sin citas.

Errores menores del filtro, reproducidos y sin corregir. En esta corrida no costaron ninguna oferta, porque las afectadas tenían además otro motivo de descarte:
- "Jefe(a) de Producto" no se reconoce como rol de producto ("Jefe de Producto" sí): los paréntesis parten la frase.
- "Inglés avanzado o portugués" se lee como portugués excluyente: la palabra "avanzado" queda entre los dos idiomas y no se detecta la alternativa.

**H9 cerrado el 2026-12-03** con la aprobación de Abel.

**Corrección de los dos errores del filtro (2026-12-03, pedido de Abel).** En `hard-filters.ts`:
- El doble género se quita del título antes de comparar: "Jefe(a)", "Jefe/a", "Dueño (a)".
- El nivel puede ir entre los dos idiomas: "Inglés avanzado o portugués", "English C1 or fluent Portuguese". "Inglés avanzado y portugués avanzado" sigue descartando. Con barra ("inglés avanzado / portugués avanzado") también, porque suele ser una lista de requisitos.
- Comparación con 255 ofertas reales (sin We Work Remotely, cuyo texto no se guarda, ni LinkedIn): cambian 3 (dos Product Designer de WiTi y "Jefe(a) de Producto y Proyectos" de Vain). Las tres siguen descartadas por otros motivos.

## H7 · Puesta en marcha

Aprobado por Abel el 2026-12-03. El horario sale de la Fase 4 (8:00 AR); queda a las **7:53** porque GitHub recomienda evitar la hora en punto (aprobado por Abel el 2026-12-04, junto con el merge a main). GitHub puede demorar las corridas programadas.

**`.github/workflows/daily.yml`, en orden**
1. Trae el estado. Si GitHub no responde, la corrida se corta: tomarlo como vacío repetiría los emails y pisaría lo guardado.
2. Recolecta, filtra y puntúa (`collect -- --puntuar --diaria`). Termina con error solo si no respondió ninguna fuente o no se pudo puntuar nada; un error parcial queda en el log (RNF-05).
3. Manda las alertas y, si toca, el resumen (`digest -- --diaria`). Guarda después de cada alerta, para no repetirla si falla la siguiente.
4. Guarda el estado, aunque haya fallado un paso anterior.
5. Si algo falló, manda el email de error con los errores del log y el link (HU-11 CA2). Si falla la instalación o el propio Gmail, queda la notificación de GitHub.

**Estado en la rama `estado` (`scripts/estado.sh`), no en main.** La Fase 3 decía "commit en el repo". Va en una rama aparte, con un único commit que se reemplaza en cada corrida, por dos motivos: Get on Board pide sacar las ofertas cerradas, y un historial las conservaría; y main queda solo para código aprobado. La contra: no hay versiones anteriores del estado para volver atrás.

**Permiso nuevo:** `contents: write`, para subir esa rama. Se instala con `--ignore-scripts`, así las dependencias no ejecutan código de instalación con ese permiso.

**Reglas (`src/pipeline/diaria.ts`, `seleccion.ts`, `store.ts`)**
- **Resumen:** los lunes (hora Argentina). Si el lunes no hubo corrida o falló, sale en la siguiente. La primera vez espera al lunes.
- **Cola de puntaje:** sale del estado y no solo de lo leído hoy. Antes, una oferta de LinkedIn sin puntuar se perdía.
- **Preliminares:** si más tarde aparece la descripción, se vuelven a puntuar.
- **Misma oferta en otra fuente, sin descripción:** se conserva la versión completa.
- **Depuración:** Get on Board, lo que su API ya no devuelve o no se vio en 24 h (si ya salió en un email, queda el registro sin la descripción); descripciones de ofertas no vistas hace 30 días.
- **Fuente caída** (agregado, no estaba en la spec): un email único cuando una fuente cumple 3 días sin leerse bien. Límite: no avisa si la fuente no se leyó bien nunca.

**Probado en local:** `estado.sh` contra un repo temporal (primera vez, guardar dos veces, recuperar igual, un solo commit, origen caído = error); la corrida diaria dos veces (0 nuevas en la segunda) y sin modelos (error, como corresponde). **Sin probar hasta el merge:** el workflow en Actions, el envío del email de error y el guardado contra GitHub, porque GitHub no deja correr un workflow nuevo que no está en la rama principal.

**Primera corrida (2026-12-04, manual).** 6 de 7 fuentes, 267 ofertas, 75 pasan, 75 puntuadas con Claude en 8 pedidos, 8 alertas, estado guardado. **Get on Board: HTTP 403.** Desde una PC respondía 200 ese mismo día, y el día anterior respondía desde Actions; su API está detrás de Cloudflare. Probable bloqueo pasajero a las IPs de GitHub. No se intenta esquivarlo. Cambios:
- `comun.ts` (`pedir`): reintentos opcionales ante 403, 429 y 5xx; Get on Board espera 30 s y 90 s. Si vuelve a fallar, el error dice si fue Cloudflare (encabezado `cf-mitigated`).
- **Aviso de fuente caída:** cuenta desde la primera falla (`fallandoDesde` en el estado), no desde la última lectura buena. Antes, una fuente que nunca se leyó bien, como Get on Board en esta corrida, no avisaba nunca.
- Si el bloqueo sigue, las opciones son escribirle a Get on Board o dejar la fuente; las decide Abel.

**Fallo forzado (2026-12-04, Abel):** la corrida terminó en rojo, como corresponde. Llegó el email de error (confirmado por Abel): criterio de aceptación cumplido.

## H8 · Primeros datos (2026-12-04, durante las corridas del H7)

**Opinión de Abel sobre las 8 alertas de la primera corrida: 8 de 8 le sirven.**

| Alerta | Puntaje | Abel |
|---|---|---|
| ASAPP · Senior PM, Messaging Platform & AI Services | 92 | Buena |
| Jeeves · Senior PM, Credit | 90 | Bien; suma que mencione el dominio bancario |
| Alpaca · PM, Margin & Risk (Prime) | 90 | Bien |
| Alpaca · PM, Market Data | 90 | Bien |
| Alpaca · PM, Trading (Prime) | 90 | Bien |
| CookUnity · Sr. PM, Revenue Engine | 90 | Bien. Ya se había postulado por LinkedIn, sin entrevista |
| OneClick Data · Platform Product Owner | 90 | Bien. Ya se había postulado por LinkedIn: entrevista y rechazo sin explicación |
| Astra Group · PO Senior Product CX | 90 | Buen filtro |

**Lo que surge**
- **Precisión de las alertas:** 8 de 8. El umbral de 90 no parece demasiado bajo; con más semanas se verá si es demasiado alto (lo que quedó en 85–89).
- **Ofertas en las que ya aplicó:** el agente no lo sabe, así que se las vuelve a mandar. Es el registro de seguimiento (HU-13, corte 2): conviene adelantarlo al H8.
- **Una alerta por oferta:** 3 de Alpaca llegaron en 3 emails. Abel pregunta por qué no vienen juntas. **Aprobado por Abel el 2026-12-04** (HU-10 CA3): un solo email por corrida, agrupado por empresa. `alertasDelDia` en `templates.ts`; con una sola oferta, el formato de siempre. En la rama; se mergea después de las 3 corridas del H7.
- **Himalayas y LinkedIn:** muchas ofertas de Himalayas también están publicadas en LinkedIn, donde Abel ya las ve o ya aplicó. El agente une la misma oferta solo si llegó en una alerta de LinkedIn.

## H10 · Seguimiento del embudo (adelantado)

Aprobado por Abel el 2026-12-04 (diseño en la Fase 3). Construido en la rama `h0-esqueleto`: no se mergea hasta después de la corrida del lunes 7, para que las 3 corridas del H7 prueben el mismo código.

- `email/respuestas.ts`: interpreta las líneas `#código estado[: motivo]` (sin red) y las registra en el estado. Cada respuesta se procesa una vez (Message-ID).
- `email/imap.ts` (`leerEnviadosAMiMismo`): lee Enviados en solo lectura. Los emails del propio agente también están ahí, pero no tienen `In-Reply-To`: se ignoran.
- `pipeline/seleccion.ts`: `asignarCodigos` (primero las ya enviadas sin código, por fecha de envío) y `embudo`. Las ofertas con seguimiento no salen en alertas ni resúmenes, y no se vuelven a puntuar.
- `digest.ts --diaria`: lee las respuestas antes de elegir qué enviar; si hay líneas que no entiende, manda el aviso. Si Gmail falla, sigue sin el seguimiento.
- Las 8 alertas del 2026-12-04 reciben los códigos #1 a #8 en la primera corrida con el H10, y entran todas en el resumen del lunes (vista previa con el estado real).
- El embudo cuenta ofertas distintas por estado registrado (no deduce estados: un "entrevista" sin "apliqué" no suma una aplicada).

**Sin probar hasta el merge:** la lectura real de Enviados en Gmail. Se verifica con la primera respuesta de Abel.

## Cierre del H7 (2026-12-09)

Revisado sobre el estado guardado en la rama `estado` (no hay acceso a la lista de corridas de Actions desde el chat):

| Corrida (hora AR) | Ofertas nuevas | Notas |
|---|---|---|
| Sáb 5, 15:58 | 124 | |
| Dom 6, 15:55 | 28 | |
| Lun 7, 21:04 | 14 | Primer resumen semanal: 10 ofertas |
| Mar 8, 19:06 | 18 | Las 7 fuentes sin errores; Get on Board volvió |

- Sin alertas repetidas. Desde el 4 no hubo alertas nuevas: las ofertas nuevas con 90 o más eran de LinkedIn, con puntaje preliminar (no alertan, por diseño).
- 451 ofertas en el estado, 121 pasan el filtro, todas puntuadas. Un solo pedido al modelo el martes.
- **Demora del cron:** programado a las 7:53 AR, corrió entre 8 y 13 horas tarde. Se mide en el H8; si sigue, se propone dispararlo desde afuera.
- **Duplicado entre fuentes:** ASAPP salió dos veces en el resumen ("Senior Product Manager, Messaging Platform & AI Services" en Himalayas y "Product Manager, …" en LinkedIn). La regla de la HU-05 no los une porque el título difiere. Se propone un ajuste en el H8.

Abel aprueba cerrar el H7 y mergear a main las alertas agrupadas y el H10. Arranca el H8.

## H8 · Duplicados entre fuentes con títulos parecidos (HU-05 CA3)

Aprobado por Abel el 2026-12-09 (diseño en la Fase 3). Construido en la rama `h0-esqueleto`:
- `dedupe.ts`: `claveAmplia` (empresa sin sufijos societarios; título sin nivel ni paréntesis) y `fuentesDe` (la fuente propia y las de "también en").
- `store.ts`: `registrarOfertas` une una oferta nueva a la guardada de otra fuente con la misma clave. La guardada conserva su id, y con él el código, el puntaje, los envíos y el seguimiento. Devuelve en `alias` el id de hoy → id guardado. `unirParecidasGuardadas` une los pares de antes de la regla; corre al principio de cada recolección y, una vez unidos, no vuelve a encontrar nada.
- `collect.ts`: filtra la oferta guardada, con el texto de la fuente de hoy si es de We Work Remotely.
- No une dentro de una misma fuente, ni con una oferta que ya tiene un link de esa fuente en "también en".
- Los tests de `diaria.test.ts` usaban el mismo título en dos fuentes: ahora cada oferta de prueba tiene su título.

**Probado sobre el estado real del 2026-12-08:** une 2 pares, ASAPP y DistroKid, y se conserva la versión de Himalayas, la primera que se vio. 187 tests en verde.

**Merge (2026-12-11).** Mergeado a main con el OK de Abel. Demora medida hasta ahora (programado 7:53 AR): sáb 5 15:58, dom 6 15:55, lun 7 21:04, mar 8 19:06, mié 9 22:09, jue 10 0:55 del viernes. De 8 a 17 horas, y en aumento.
