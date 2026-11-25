# Guía de setup (una sola vez)

Cubre HU-01. Se usa en el H0 de la Fase 4. Nada de esto tiene costo ni pide medios de pago.

| # | Qué | Tiempo |
|---|---|---|
| 1 | Alertas de empleo en LinkedIn | ~5 min |
| 2 | Acceso a Gmail (Google Cloud) | ~15 min |
| 3 | API key de Gemini | ~2 min (o reutilizar la de AgenteKPIs) |
| 4 | Secrets en GitHub | ~5 min |

> 🔒 Las claves se cargan directo en GitHub Secrets. Nunca se suben al repo ni se pegan en el chat.

---

## 1. Alertas de LinkedIn

Se configuran desde la cuenta de LinkedIn de Abel; el agente no opera esa cuenta, solo lee los emails que LinkedIn envía.

Para cada búsqueda:

1. Abrir el link.
2. Verificar los filtros: **Remoto** y la ubicación correcta.
3. Activar **"Activar alerta" / "Set alert"** (arriba de los resultados).
4. Frecuencia **Diaria**, notificación **por email**.

| Búsqueda | Link |
|---|---|
| Product Manager · Argentina · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Manager&location=Argentina&f_WT=2 |
| Product Owner · Argentina · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Owner&location=Argentina&f_WT=2 |
| Product Manager · Latinoamérica · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Manager&location=Latin%20America&f_WT=2 |
| Product Owner · Latinoamérica · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Owner&location=Latin%20America&f_WT=2 |

Verificación: https://www.linkedin.com/jobs/jam/ (Alertas de empleo). Los primeros emails llegan en 1–2 días.

---

## 2. Gmail (Google Cloud)

Crear un proyecto y usar la Gmail API **no tiene costo y no requiere cuenta de facturación**. Si Google ofrece una "prueba gratuita" o pide una tarjeta, no hace falta aceptarla.

### 2.1 Proyecto y API

1. Crear el proyecto: https://console.cloud.google.com/projectcreate → nombre `agente-ofertas` → **Create**.
2. Verificar que `agente-ofertas` quede seleccionado arriba a la izquierda.
3. Habilitar la Gmail API: https://console.cloud.google.com/apis/library/gmail.googleapis.com → **Enable**.

### 2.2 Pantalla de consentimiento (Google Auth Platform)

4. https://console.cloud.google.com/auth/overview → **Get started**:
   - App name: `Agente Ofertas`
   - User support email: el propio Gmail
   - Audience: **External**
   - Contact information: el propio Gmail
   - Aceptar la política → **Create**.
5. Permisos: https://console.cloud.google.com/auth/scopes → **Add or remove scopes** → tildar:
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/gmail.send`
   - Si no aparecen en la lista, pegarlos en **Manually add scopes** → **Add to table** → **Update** → **Save**.
6. Publicar: https://console.cloud.google.com/auth/audience → **Publish app** → **Confirm**. Tiene que decir **"In production"**.
   > ⚠️ **Paso crítico.** En "Testing" la autorización vence a los 7 días y el agente deja de funcionar sin avisar. No hace falta pedir la verificación de Google: es de uso personal.

### 2.3 Credenciales

7. https://console.cloud.google.com/auth/clients → **Create client** → Application type: **Desktop app** → nombre `agente-ofertas-local` → **Create**.
8. **Download JSON** → guardarlo como `credentials.json` en la raíz del proyecto local (está en `.gitignore`).

### 2.4 Refresh token (cuando exista el código, en el H0)

9. Correr `npm run auth:gmail`. Abre el navegador para autorizar.
10. Google muestra **"Google hasn't verified this app"**: es esperado porque la app es propia. **Advanced → Go to Agente Ofertas (unsafe)** → tildar los permisos → **Continue**.
11. El script imprime el refresh token → cargarlo en GitHub (paso 4).

---

## 3. Gemini (capa gratuita)

1. Reutilizar la `GEMINI_API_KEY` de AgenteKPIs, o crear una en https://aistudio.google.com/apikey.
2. Revisar los límites vigentes de `gemini-3.6-flash` en https://aistudio.google.com/usage y anotarlos en la bitácora (define el presupuesto de pedidos).

> **Privacidad:** en la capa gratuita, Google puede usar el contenido enviado para mejorar sus productos. Por eso el agente envía un perfil sin datos de contacto.

---

## 4. Secrets en GitHub

https://github.com/abellatuf/Agente-Busqueda-Ofertas-Laborales/settings/secrets/actions → **New repository secret**:

| Secret | De dónde sale |
|---|---|
| `GEMINI_API_KEY` | Paso 3 |
| `OPENROUTER_API_KEY` | Opcional (respaldo): https://openrouter.ai/keys |
| `GMAIL_CLIENT_ID` | `credentials.json` → `client_id` |
| `GMAIL_CLIENT_SECRET` | `credentials.json` → `client_secret` |
| `GMAIL_REFRESH_TOKEN` | Paso 2.4 |
