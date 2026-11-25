# Guía de setup (una sola vez)

Cubre HU-01. Se usa en el H0 de la Fase 4. Nada de esto tiene costo ni pide medios de pago.

| # | Qué | Tiempo | Estado |
|---|---|---|---|
| 1 | Alertas de empleo en LinkedIn | ~5 min | |
| 2 | Contraseña de aplicación de Gmail | ~3 min | ✅ Generada ("Agente Ofertas") |
| 3 | API key de Gemini | ~2 min (o reutilizar la de AgenteKPIs) | |
| 4 | Secrets en GitHub | ~5 min | |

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

## 2. Contraseña de aplicación de Gmail

1. Tener activada la verificación en 2 pasos: https://myaccount.google.com/signinoptions/twosv
2. Ir a https://myaccount.google.com/apppasswords → nombre `Agente Ofertas` → **Crear**.
3. Google muestra una contraseña de 16 letras (en 4 grupos). Copiarla directo al secret `GMAIL_APP_PASSWORD` (paso 4). No hace falta guardarla en otro lado: si se pierde, se genera otra.

**Revocar:** en el mismo link, ícono de papelera junto a "Agente Ofertas". El agente deja de acceder al instante.

> El proyecto `agente-ofertas` de Google Cloud ya no se usa. Se puede borrar desde https://console.cloud.google.com/iam-admin/settings → **Shut down**.

---

## 3. Gemini (capa gratuita)

1. Reutilizar la `GEMINI_API_KEY` de AgenteKPIs, o crear una en https://aistudio.google.com/apikey.
2. Revisar los límites vigentes de `gemini-3.6-flash` en https://aistudio.google.com/usage y anotarlos en la bitácora (define el presupuesto de pedidos).

> **Privacidad:** en la capa gratuita, Google puede usar el contenido enviado para mejorar sus productos. Por eso el agente envía un perfil sin datos de contacto.

---

## 4. Secrets en GitHub

https://github.com/abellatuf/Agente-Busqueda-Ofertas-Laborales/settings/secrets/actions → **New repository secret**:

| Secret | Valor |
|---|---|
| `GMAIL_USER` | La dirección de Gmail completa |
| `GMAIL_APP_PASSWORD` | La contraseña de aplicación del paso 2 (con o sin espacios) |
| `GEMINI_API_KEY` | Paso 3 |
| `OPENROUTER_API_KEY` | Opcional (respaldo): https://openrouter.ai/keys |

Para correr en local, los mismos valores van en un archivo `.env` (está en `.gitignore`).
