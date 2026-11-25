# Fase 5 · Implementación y validación

_Estado: 🔨 En curso — 2026-11-25_

## Cómo correr el proyecto

```bash
npm ci
npm run typecheck   # tipos
npm test            # tests (no usan red ni cuota)
npm run check:conexiones   # prueba Gmail y Gemini (necesita .env o Secrets)
```

Node 24 ejecuta TypeScript directamente (sin paso de build).

## Avance por hito

| Hito | Estado | Notas |
|---|---|---|
| H0 · Esqueleto y conexiones | ✅ Cerrado el 2026-11-25 | Verificación real OK en Actions |
| H1 · Himalayas | ⏳ | |
| H2 · LinkedIn | ⏳ | Necesita emails de alertas en el buzón |
| H3 · Dedupe y filtros duros | ⏳ | |
| H4 · Set de evaluación | ⏳ | Candidatos ya guardados en `evals/candidatos/` |
| H5 · Scoring | ⏳ | |
| H6 · Emails | ⏳ | |
| H7 · Puesta en marcha | ⏳ | |
| H8 · Validación | ⏳ | |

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
