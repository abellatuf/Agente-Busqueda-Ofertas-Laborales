# 04 · Setup (una sola vez)

Tres cosas para configurar a mano. Ninguna tiene costo.

| # | Qué | Tiempo |
|---|---|---|
| 1 | Alertas de empleo en LinkedIn | ~5 min |
| 2 | Acceso a Gmail (Google Cloud) | ~15 min |
| 3 | API key de Gemini | ~2 min (o reutilizar la de AgenteKPIs) |

---

## 1. Alertas de LinkedIn

Las alertas se configuran desde la cuenta de LinkedIn del usuario: el agente no puede (ni debe) operar esa cuenta. LinkedIn envía los resultados por email, y el agente los lee desde Gmail.

Para cada búsqueda de la tabla:

1. Abrir el link.
2. Verificar que los filtros sean **Remoto** y la ubicación correcta.
3. Activar el interruptor **"Activar alerta" / "Set alert"** (arriba de los resultados).
4. En la configuración de la alerta: frecuencia **Diaria**, notificación **por email**.

| Búsqueda | Link |
|---|---|
| Product Manager · Argentina · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Manager&location=Argentina&f_WT=2 |
| Product Owner · Argentina · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Owner&location=Argentina&f_WT=2 |
| Product Manager · Latinoamérica · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Manager&location=Latin%20America&f_WT=2 |
| Product Owner · Latinoamérica · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Owner&location=Latin%20America&f_WT=2 |

> `f_WT=2` es el filtro de LinkedIn para "Remoto". Se pueden sumar búsquedas después (ej.: "AI Product Manager", "Technical Product Manager").

Verificación: las alertas aparecen en **LinkedIn → Empleos → Alertas de empleo**. Los primeros emails llegan en 1–2 días.

---

## 2. Acceso a Gmail (Google Cloud)

El agente necesita **leer** los emails de alertas de LinkedIn y **enviar** el resumen al propio usuario.

### 2.1 Crear el proyecto y habilitar la API

1. Entrar a https://console.cloud.google.com/ con la cuenta de Gmail que recibe las alertas.
2. Selector de proyectos (arriba a la izquierda) → **New project** → nombre `agente-ofertas` → **Create**. Verificar que quede seleccionado.
3. Ir a https://console.cloud.google.com/apis/library/gmail.googleapis.com → **Enable**.

### 2.2 Pantalla de consentimiento (Google Auth Platform)

4. Ir a https://console.cloud.google.com/auth/overview → **Get started**.
   - App name: `Agente Ofertas`
   - User support email: el propio Gmail
   - Audience: **External**
   - Contact email: el propio Gmail
   - Aceptar la política → **Create**.
5. Menú **Data Access** → **Add or remove scopes** → filtrar y tildar:
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/gmail.send`
   - → **Update** → **Save**.
6. Menú **Audience** → **Publish app** → confirmar. El estado tiene que quedar en **"In production"**.
   > ⚠️ **Paso crítico.** En estado "Testing", la autorización vence a los 7 días y el agente deja de funcionar sin avisar. No hace falta pedir la verificación de Google: es una app de uso personal.

### 2.3 Crear las credenciales

7. Menú **Clients** → **Create client** → Application type: **Desktop app** → nombre `agente-ofertas-local` → **Create**.
8. **Download JSON** y guardarlo como `credentials.json` en la raíz del proyecto local.
   > 🔒 Este archivo es secreto: está en `.gitignore` y **nunca** se sube al repo.

### 2.4 Generar el refresh token (cuando exista el código)

9. Correr `npm run auth:gmail` (se crea en la iteración 0). Abre el navegador para autorizar.
10. Google muestra **"Google hasn't verified this app"** porque la app es propia y no está verificada. Es esperado: **Advanced → Go to Agente Ofertas (unsafe)** → tildar los permisos → **Continue**.
11. El script imprime el refresh token. Cargarlo en GitHub (ver sección 4).

---

## 3. API key de Gemini (capa gratuita)

1. Reutilizar la `GEMINI_API_KEY` de AgenteKPIs, o crear una nueva en https://aistudio.google.com/apikey.
2. Revisar los límites vigentes de la capa gratuita en AI Studio. El volumen del agente es bajo (solo las ofertas que pasan los filtros duros), así que debería entrar con margen; el código igual respeta los límites con pausas y reintentos.

> **Privacidad:** en la capa gratuita, Google puede usar el contenido enviado para mejorar sus productos. Por eso el agente envía un **perfil sin datos de contacto** (`config/perfil.md`) y no el CV completo. Las ofertas son públicas.

---

## 4. Secrets en GitHub

En el repo: **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | De dónde sale |
|---|---|
| `GEMINI_API_KEY` | Paso 3 |
| `GMAIL_CLIENT_ID` | `credentials.json` → `client_id` |
| `GMAIL_CLIENT_SECRET` | `credentials.json` → `client_secret` |
| `GMAIL_REFRESH_TOKEN` | Paso 2.4 |
