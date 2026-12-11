# Fase 3 · Diseño del agente

_Estado: 🟡 En revisión — 2026-11-25_

## Principios

1. **El código determinístico filtra; el LLM interpreta.** Los criterios duros son reglas en código. El LLM solo evalúa lo que necesita juicio: cultura de producto, ajuste con el perfil y detector de rol de proyecto.
2. **Humano en el circuito.** El agente recomienda; nunca aplica.
3. **Push, no pull.** Las ofertas llegan por email.
4. **Costo $0.** Cada decisión se mide también en pedidos al modelo.

## Rol del agente

No es un chat: es un **pipeline batch** que corre una vez por día sin intervención. El único punto de contacto con Abel es el email. El LLM cumple un solo rol, **evaluador**, con salida estructurada.

## Fuentes (validadas el 2026-11-25; las del corte 2, revisadas el 2026-12-03 en el H9)

| Fuente | Corte | Acceso | Resultado de la prueba | Notas / términos |
|---|---|---|---|---|
| **LinkedIn** | 1 | Alertas de empleo en Gmail → IMAP (solo lectura) | — | Sin descripción → puntaje preliminar. |
| **Himalayas** | 1 | API JSON (`/jobs/api/search?q=...&country=AR`) | ✅ **159 ofertas de producto elegibles desde Argentina** | Trae `locationRestrictions` y `seniority` estructurados. |
| Get on Board | 2 (H9) | API JSON (`/api/v0/search/jobs`) | ✅ 65 con título de producto, 4 pasan | [Permite productos con IA](https://www.getonbrd.com/help/how-can-i-use-get-on-board-public-api-to-show-jobs-on-my-site). Nombrar la fuente, linkear a `public_url`, no alterar los datos, quitar en 24 h lo que desaparece. 20 pedidos cada 5 s. No entrenar modelos. |
| Remotive | 2 (H9) | API JSON | ✅ Responde: 15 ofertas, 0 de producto | [API](https://remotive.com/api-documentation): nombrar y linkear; no redistribuir; hasta 4 pedidos por día; 24 h de demora. El filtro `category` ya no funciona. |
| We Work Remotely | 2 (H9) | RSS | ✅ 70 con título de producto, 1 pasa | [RSS](https://weworkremotely.com/remote-job-rss-feed) con links atribuidos. La descripción solo la leen los filtros en el momento; no se guarda ni va al modelo (duda sobre los términos de su API): puntaje preliminar. Ver Fase 5, H9. |
| Remote OK | 2 (H9) | API JSON | ✅ 11 con título de producto, 0 pasan | Exige mencionar y linkear, sin logo. No se guarda la descripción (robots.txt: `use=reference`): puntaje preliminar. |
| Working Nomads | 2 (H9) | API JSON | ✅ Responde: 39 ofertas, 0 de producto | Una búsqueda por palabras en sus términos no encontró restricciones a la API; no se leyeron completos. |

## Arquitectura

```
            GitHub Actions (cron diario)
                       │
   ┌───────────────────┴────────────────────┐
   │ 1. Collectors (LinkedIn vía IMAP,       │
   │    Himalayas, …) → esquema `Job`       │
   │ 2. Dedupe + ya vistas (data/jobs.json)  │
   │ 3. Filtros duros (código)               │
   │ 4. Scoring LLM en lotes                 │
   │    (cola: pendientes si no hay cuota)   │
   │ 5. Guarda resultados (data/jobs.json)   │
   │ 6. Email: alerta (≥90) / resumen lunes  │
   └───────────────────────────────────────┘
                       │
           Gmail SMTP (envía solo a Abel)
```

El estado se guarda en un JSON del propio repo (privado), en la rama `estado`, con un solo commit que cada corrida reemplaza (H7, 2026-12-03; ver Fase 5).

### Módulos del código

```
src/
  collectors/        # uno por fuente: linkedin-imap.ts, himalayas.ts, …
  pipeline/
    dedupe.ts        # id = hash(empresa + título normalizados); claveAmplia para la misma oferta en otra fuente (HU-05 CA3)
    hard-filters.ts  # reglas de HU-06, cada descarte con motivo
    scoring.ts       # lotes, cola, presupuesto de pedidos
    seleccion.ts     # qué ofertas van en el resumen y en las alertas
  llm/               # capa de modelos: anthropic.ts (Claude), gemini.ts, openai-compatible.ts (OpenAI, GitHub Models y Groq), cadena.ts
  email/
    smtp.ts          # destinatario fijo = GMAIL_USER
    templates.ts     # resumen semanal, alerta, error
  state/store.ts     # data/jobs.json
  digest.ts          # npm run digest: --preview, --prueba, --alertas, --resumen
  run.ts             # orquesta una corrida diaria
config/
  perfil.md          # perfil sin datos de contacto
  criterios.ts       # umbrales, zonas horarias, keywords de exclusión
evals/
  dataset.json       # ~20 ofertas etiquetadas por Abel (HU-12)
```

Agregar una fuente = agregar un archivo en `collectors/` que devuelva `Job[]` (HU-04 CA2).

### Acceso a Gmail

- **Autenticación:** usuario de Gmail + contraseña de aplicación ("Agente Ofertas"). Se descartó OAuth / Gmail API porque publicar la app exigía un dominio verificado propio (ver bitácora).
- **Lectura (IMAP, `imap.gmail.com:993`):** el buzón se abre en modo **solo lectura** (`EXAMINE`, `BODY.PEEK`), filtrando por remitente de alertas de LinkedIn y fecha posterior a la última corrida.
- **Envío (SMTP, `smtp.gmail.com:465`):** el destinatario es siempre `GMAIL_USER`; el código no acepta otros destinatarios.

### Duplicados entre fuentes con títulos parecidos (HU-05 CA3) — _aprobado por Abel el 2026-12-09_

**El caso.** En el resumen del 7 de diciembre, ASAPP salió dos veces: "Senior Product Manager, Messaging Platform & AI Services" (Himalayas, 92) y "Product Manager, Messaging Platform & AI Services" (LinkedIn, 95 preliminar). El id es empresa + título normalizados, y "Senior" los separa.

**Regla propuesta.** Al registrar una oferta nueva, se busca en el estado una de **otra fuente** con la misma clave amplia:
- **Empresa** normalizada sin sufijos societarios: Inc, LLC, Ltd, S.A., SRL, Corp, GmbH ("OneClick Data, Inc." = "OneClick Data").
- **Título** normalizado sin palabras de nivel (Senior, Sr, Semi Senior, SSr, Junior, Jr, Mid, Lead, Staff, Principal, Associate, I, II, III) y sin lo que va entre paréntesis ("Growth Product Manager (Senior to Staff)" = "Growth Product Manager").
- Lo que va después de " - " o " | " **se mantiene**: separa equipos distintos (Alpaca publica "Product Manager - Market Data" y "Product Manager - Derivatives").

Si la encuentra, la nueva se une a la que ya estaba: **el id no cambia**, así que se conservan el código, el puntaje, lo enviado y el seguimiento. Queda la versión más completa (la que trae descripción) y el link de la otra en "también en". Si la guardada ya tiene puntaje definitivo, no se vuelve a puntuar.

**Solo entre fuentes distintas.** Dentro de una misma fuente, dos títulos así son dos publicaciones distintas: Velozient publica "Senior Product Manager" y "Product Manager" en LinkedIn; Bitwarden, "Senior Product Manager - Platform" y "Product Manager - Platform" en We Work Remotely.

**Probado sobre el estado real (451 ofertas, 2026-12-09).**
| Regla | Une | Correctos |
|---|---|---|
| **Propuesta** | 2 pares | 2: ASAPP y DistroKid |
| Sin exigir fuentes distintas | 2 pares y 6 grupos más | 2 (Velozient, Bitwarden, ScaleJet, Avery Dennison y 2 de BC Tecnología unidos por error) |
| Además cortando lo que va después de " - " | ~20 grupos | 2 (Alpaca, Jeeves, Kraken, Mercury… unidos por error) |

**Los pares que ya están** (ASAPP y DistroKid) se unen una sola vez al implementarlo: se conserva la que ya salió por email, y la otra queda como link.

**Riesgo.** Si una empresa publica dos puestos distintos que solo difieren en el nivel, uno en cada fuente, se ven como uno. El link a la otra fuente queda visible en la tarjeta, así que no se pierde.

### Esquema `Job`

```ts
interface Job {
  id: string;              // hash(empresa + título normalizados)
  source: string;          // linkedin | himalayas | ...
  url: string;
  title: string;
  company: string;
  description?: string;    // vacío en LinkedIn
  locationRestrictions: string[];
  timezoneRestrictions?: number[]; // husos en horas respecto de UTC (ej.: -3)
  seniority?: string;
  location?: string;       // ubicación tal como la publica la fuente
  workplace?: "remoto" | "hibrido" | "presencial"; // etiqueta de la fuente; la descripción manda (HU-06 CA6)
  salary?: { min?: number; max?: number; currency?: string; period?: string };
  publishedAt: string;
  alsoAt?: string[];       // links de la misma oferta en otras fuentes (HU-05)
}
```

### Salida del scoring

```ts
interface JobScore {
  jobId: string;
  score: number;                  // 0–100
  preliminary: boolean;
  roleType: "product" | "project" | "mixed";
  productCultureSignals: string[];
  redFlags: string[];
  seniorityFit: "under" | "fit" | "over";
  whyApply: string;
  topes: string[];        // señales de tope encontradas (el código deja el score en ≤ 40)
  evaluadoPor: string;    // "proveedor/modelo"
  evaluadoEn: string;
}
```

**Reglas que aplica el código sobre la respuesta del modelo** (determinísticas, no dependen del modelo):
- Sin descripción → `preliminary: true`.
- Alguna señal de tope → score ≤ 40.
- `roleType = project` → score ≤ 65 y ⚠️ "posible rol de proyecto" (HU-08 CA3).
- `roleType = mixed` → ⚠️ "rol mixto producto/proyecto", sin tope.

**Cadena ante fallas:** 429 o configuración (401/403/404/413, o un 200 que no es JSON) → siguiente proveedor. 5xx o sin conexión → hasta 3 reintentos con esperas de 30, 60 y 120 s. El 5xx cuenta para la cuota diaria (Google lo cuenta); solo la caída de red no. Respuesta mala (JSON inválido) → un reintento. Un proveedor que agota sus reintentos queda fuera por el resto de la corrida.
- Salario publicado debajo del mínimo → advertencia, sin bajar el score.

## Modelos y presupuesto de pedidos

| Pieza | Elección |
|---|---|
| Principal (desde el 2026-12-02) | **Claude Haiku 5.5** (`claude-haiku-5-5`, pago por uso, salida estructurada). Necesita `ANTHROPIC_API_KEY`. |
| Primer respaldo | Gemini `gemini-3.6-flash`, capa gratuita, salida estructurada (JSON schema) |
| Respaldo 1 | **GitHub Models** (capa gratuita: ~150 pedidos/día en modelos chicos, ~50 en grandes). Usa la cuenta de GitHub; en Actions se prueba primero el `GITHUB_TOKEN` con permiso `models: read` y, si no alcanza, un token personal con ese permiso. |
| Respaldo 2 | **Groq** (capa gratuita: ~1.000 pedidos/día por modelo, tope de ~200K tokens/día; ej.: `gpt-oss-120b`). Necesita `GROQ_API_KEY`. |
| Descartado | OpenRouter `:free`: solo 50 pedidos/día y modelos saturados. |

**Proveedores pagos (2026-11-30, opcionales):** Claude Haiku 5.5 (SDK de Anthropic, salida estructurada) y OpenAI gpt-6-luna. Si tienen clave, van primero en la cadena, con lotes de 10 y la oferta completa. Abel eligió **Claude**: es el principal en la recolección y en Probar emails. OpenAI queda disponible solo en **Evaluar scoring**, si se carga su clave.

**Cadena de respaldo:** Claude → Gemini → GitHub Models → Groq. Se pasa al siguiente cuando el anterior responde 429 (cuota) o falla dos veces seguidas. Si fallan los tres, el lote queda en cola. Ambos respaldos exponen una API compatible con OpenAI, así que comparten un solo cliente. Los modelos concretos de cada respaldo se eligen en el H5 con el set de evaluación. Los límites son de noviembre de 2026 y se confirman en cada proveedor al implementar.

**Restricción (verificada en AI Studio el 2026-11-25):** 20 pedidos por día (RPD), 5 por minuto (RPM) y 250K tokens por minuto (TPM). La cuota es **por proyecto de Google Cloud**: si otros agentes usan una clave del mismo proyecto, la comparten.

**Estrategia:**
- **Cuota real de Gemini (comprobada el 2026-11-26):** 20 pedidos por día en la capa gratuita, contando los 503; el agente se permite 15.
- **Lotes:** hasta 10 ofertas por pedido en Gemini → un pedido devuelve un array de `JobScore`. Los respaldos aceptan pedidos más chicos (~8.000 tokens), así que cada proveedor arma su lote: GitHub Models 4 ofertas con hasta 2.500 caracteres de descripción cada una; Groq 3 ofertas con 2.000 caracteres y un pedido por minuto.
- **Presupuesto diario:** ≤ 15 pedidos para scoring (≈ 150 ofertas) + 5 de reserva para reintentos.
- **Cola:** lo que no entra hoy se evalúa mañana. La primera corrida (backlog de ~160 ofertas de Himalayas) puede tardar 1–2 días; después el volumen diario de ofertas nuevas es mucho menor.
- **Contexto fijo** en cada pedido: perfil sin contacto + reglas de la Fase 2.
- **Ritmo:** como máximo 1 pedido cada 15 s (4 por minuto), para no llegar al límite de 5 RPM.
- **Trazabilidad del modelo:** cada `JobScore` guarda qué proveedor y modelo lo evaluó, porque cada modelo puede puntuar distinto.
- **Respuesta inválida** (JSON que no cumple el schema): se reintenta una vez; si vuelve a fallar, el lote queda en cola y se registra.

## Salida: email

| Envío | Cuándo | Contenido |
|---|---|---|
| Resumen semanal | Lunes a la mañana (hora Argentina) | Top 10 con score ≥ 70 |
| Alerta inmediata | Día en que aparece una oferta ≥ 90 (no preliminar) | Solo esa oferta |
| Error | Si la corrida falla por completo | Motivo y link a la corrida |

**Reglas de selección (H6):** solo ofertas que pasan los filtros y tienen puntaje. Cada oferta sale una sola vez en un resumen y una sola vez en una alerta (el estado guarda `enviado.resumen` y `enviado.alerta`). El resumen toma las vistas en los últimos 7 días (siguen publicadas). Los avisos repetidos entre el filtro y el modelo se muestran una sola vez. El HTML escapa el texto de las ofertas y solo acepta links http(s). El encabezado del resumen estima la lectura (200 palabras por minuto).

```
[87] Senior Product Manager — Empresa X · Remote LATAM · Himalayas
✅ Fintech/pagos · ✅ Discovery y OKRs · ✅ AI
⚠️ Salario no publicado
Por qué aplicar: <1–2 líneas conectadas con el perfil>
→ Ver oferta
```

## Seguimiento del embudo (HU-13, H10) — _aprobado por Abel el 2026-12-04_

Abel eligió registrar lo que hace con cada oferta **respondiendo los emails del agente** (2026-12-04): no suma otra herramienta (HU-13 CA1) ni credenciales nuevas.

**Código por oferta.** Cada oferta recibe un número corto (`#12`) la primera vez que sale en un email, y lo conserva en todos los emails siguientes (alerta y resumen). Va al principio de la tarjeta: `#12 · [92] Senior PM — ASAPP`. El estado guarda `codigo` en la oferta y `proximoCodigo` en el estado.

**Cómo se responde.** Abel responde cualquier email del agente con una línea por oferta, arriba del texto citado:

```
#12 apliqué
#14 entrevista
#15 descarto: pide inglés nativo
```

| Estado | También acepta | Qué significa |
|---|---|---|
| `apliqué` | aplique, postulé, me postulé | Se postuló |
| `entrevista` | entrevistado | Tuvo al menos una entrevista |
| `rechazado` | rechazo, me rechazaron | La empresa dijo que no |
| `oferta` | — | Recibió una oferta |
| `descarto` | descartada, no | No le interesa |

- El motivo va después de `:` y es opcional en todos los estados. Mayúsculas y tildes no importan.
- Un mismo código puede cambiar de estado varias veces (apliqué → entrevista → rechazado): se guarda el historial con la fecha del email.
- Se ignoran las líneas citadas (las que empiezan con `>`) y todo lo que va desde "El … escribió:" hacia abajo.

**Cómo se leen.**
- Al empezar `digest -- --diaria`, antes de elegir qué enviar, con el mismo acceso IMAP de solo lectura (`EXAMINE`, `BODY.PEEK`).
- Solo se lee la carpeta **Enviados** de Gmail (atributo especial `\Sent`), mensajes dirigidos a `GMAIL_USER` desde la última lectura (menos un día de margen). Así solo cuenta lo que mandó Abel desde su cuenta: un email de otra persona que diga ser él nunca está en Enviados.
- Cada respuesta se procesa una sola vez: el estado guarda su `Message-ID` (los de los últimos 60 días).
- Si Gmail no responde, la corrida sigue sin el seguimiento y lo deja en el log; no es una falla de la corrida.

**Qué cambia con el registro.**
- Una oferta con seguimiento **no vuelve a salir** en alertas ni resúmenes (HU-13 CA3).
- El **resumen del lunes** suma una línea con el embudo, de la semana y desde la puesta en marcha: `Esta semana: 3 aplicadas · 1 entrevista · 2 descartadas. Desde el 4-12: …` (CA4). Con eso se miden las métricas de éxito de la Fase 2.
- **Líneas que no se entienden** (código que no existe o estado desconocido): llega un email corto ese mismo día con esas líneas, para corregirlas respondiendo de nuevo (CA5).
- Los motivos de descarte quedan en el estado para calibrar en el H8. **No se mandan al modelo**: usarlos en el prompt sería un cambio aparte, con su propia aprobación.

**Límites.**
- Solo se pueden registrar ofertas que salieron en un email del agente. Las 8 alertas del 2026-12-04 salieron sin código: reciben uno al implementarse, y salen con él en el primer resumen si siguen entre las mejores. Si no salen, Abel las nombra en el chat y se cargan a mano una vez.
- Una postulación hecha fuera del agente (por ejemplo, desde LinkedIn a una oferta que el agente nunca mandó) no tiene código y no se registra.

**Módulos.** `email/respuestas.ts` (interpretar líneas, sin red), `email/imap.ts` (`leerRespuestas`), `state/store.ts` (`codigo`, `seguimiento`, `respuestasLeidas`), `email/templates.ts` (código en la tarjeta, línea del embudo, aviso de líneas no entendidas), `digest.ts`.

## Corrida a horario (H8) — _aprobado por Abel el 2026-12-11_

**El problema.** La corrida está programada a las 7:53 AR con el cron de GitHub Actions, pero llegó entre 8 y 17 horas tarde (del 5 al 10 de diciembre). GitHub avisa que puede demorar las corridas programadas cuando tiene mucha carga, y hasta descartarlas. Una alerta que llega a la medianoche pierde la ventaja de aplicar entre los primeros.

**Opciones**

| Opción | Puntualidad | Qué hay que crear | Quién guarda el token |
|---|---|---|---|
| A. Más horarios en el cron de GitHub | No asegurada: es el mismo mecanismo que se demora | Nada | — |
| **B. Google Apps Script en la cuenta de Abel** (recomendada) | Entre 7:45 y 8:15 | Un token de GitHub y un script | Abel, en su cuenta de Google (propiedades del script) |
| C. Un servicio de cron externo (por ejemplo, cron-job.org) | Al minuto | Un token de GitHub y una cuenta en el servicio | Un tercero |

**Por qué B.** Apps Script corre en la cuenta de Google que Abel ya usa para el agente: no suma un tercero que guarde el token. Es gratis, y si el disparo falla, Google le manda un email con el error.

**Cómo funcionaría B**
1. Abel crea en GitHub un **token fine-grained** solo para este repo, con un único permiso: **Actions: lectura y escritura** (el mínimo que pide GitHub para lanzar un workflow). Vence en un año.
2. Abel crea un proyecto de Apps Script, pega el script ([`scripts/disparador.gs`](../scripts/disparador.gs); la versión de abajo es el borrador) y guarda el token en las propiedades del script, no en el código.
3. Un activador diario corre `dispararCorrida` cerca de las 7:45 AR. El script hace `POST /repos/…/actions/workflows/daily.yml/dispatches` con `ref: main`: es lo mismo que el botón "Run workflow".
4. **El cron de GitHub queda como respaldo.** Si el disparo externo falla, la corrida programada sale igual, tarde. Si salen las dos, la segunda no repite nada: las alertas y el resumen se marcan como enviados, la cola de puntaje queda vacía, y el grupo de concurrencia evita que se pisen.

```js
// Dispara la corrida diaria del agente (GitHub Actions). El token vive en Propiedades del script, no acá.
function dispararCorrida() {
  const token = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
  const url = "https://api.github.com/repos/abellatuf/Agente-Busqueda-Ofertas-Laborales/actions/workflows/daily.yml/dispatches";
  const r = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" },
    payload: JSON.stringify({ ref: "main" }),
    muteHttpExceptions: true,
  });
  if (r.getResponseCode() !== 204) throw new Error("GitHub respondió " + r.getResponseCode() + ": " + r.getContentText());
}

// Se corre una sola vez, a mano: crea el activador diario cerca de las 7:45 de Argentina.
function instalar() {
  ScriptApp.newTrigger("dispararCorrida").timeBased().everyDays(1).atHour(7).nearMinute(45)
    .inTimezone("America/Argentina/Buenos_Aires").create();
}
```

**Riesgos**
- **Qué permite el token:** lanzar, cancelar o borrar corridas de este repo y leer sus logs. No da acceso al código, a los secretos ni a otros repos. Si se filtra, se revoca desde GitHub en un paso.
- **Vencimiento:** a los 12 meses el disparo empieza a fallar (llega el email de Google) y la corrida vuelve a depender del cron de GitHub hasta renovar el token.
- **Medición:** la Fase 5 registra la hora de cada corrida durante el H8 para confirmar que se arregló.

## Stack

| Pieza | Elección | Costo |
|---|---|---|
| Lenguaje | TypeScript (Node 24), como AgenteKPIs | — |
| Ejecución | GitHub Actions, cron diario | Gratis |
| Email | Gmail IMAP (lectura) + SMTP (envío) con contraseña de aplicación | Gratis |
| LLM | Claude Haiku 5.5 (pago por uso) → Gemini → GitHub Models → Groq (capas gratuitas) | Menos de USD 1 por mes (estimado) |
| Estado | JSON en el repo | Gratis |
| Pruebas | Vitest + CI en cada push (RNF-07) | Gratis |
| Secretos | GitHub Actions secrets | `GEMINI_API_KEY`, `GROQ_API_KEY`, `GH_MODELS_TOKEN` (solo si el `GITHUB_TOKEN` no alcanza), `GMAIL_USER`, `GMAIL_APP_PASSWORD` |

## Evaluaciones

- Set de ~20 ofertas reales etiquetadas por Abel, con el caso testigo (HU-12).
- Se corre con un comando (`npm run eval`) y en CI cuando cambian reglas o prompts.
- Criterio de aprobación: cero falsos negativos; caso testigo = `project`.
- Los filtros duros y el dedupe se prueban con tests unitarios (sin modelo).

## Trazabilidad HU → diseño

| HU | Componente |
|---|---|
| HU-01 | [Guía de setup](guia-setup.md) |
| HU-02 | `collectors/linkedin-imap.ts` |
| HU-03 | `collectors/himalayas.ts` |
| HU-04 | `collectors/*` (corte 2) |
| HU-05 | `pipeline/dedupe.ts` + `state/store.ts` |
| HU-06 | `pipeline/hard-filters.ts` + `config/criterios.ts` |
| HU-07, HU-08 | `pipeline/scoring.ts` + `llm/*` |
| HU-09, HU-10 | `email/*` |
| HU-11 | `.github/workflows/daily.yml` + email de error |
| HU-12 | `evals/` + `npm run eval` |
| HU-13 | `email/respuestas.ts` + `email/imap.ts` + `state/store.ts` (H10) |

## Preguntas abiertas

- [ ] Confirmar el límite real de la capa gratuita en AI Studio (H0).
- [ ] Tamaño de lote óptimo (10 es la propuesta; se ajusta según la calidad en la evaluación).
- [ ] Hora de la corrida diaria (propuesta: 8:00 hora Argentina).
