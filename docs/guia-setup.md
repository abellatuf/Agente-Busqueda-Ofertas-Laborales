# Guía de setup (una sola vez)

Cubre HU-01. Se usa en el H0 de la Fase 4. Nada de esto tiene costo ni pide medios de pago.

| # | Qué | Tiempo | Estado |
|---|---|---|---|
| 1 | Alertas de empleo en LinkedIn | ~10 min | ✅ Configuradas |
| 2 | Contraseña de aplicación de Gmail | ~3 min | ✅ Generada ("Agente Ofertas") |
| 3 | API key de Gemini | ~2 min (o reutilizar la de AgenteKPIs) | |
| 4 | Secrets en GitHub | ~5 min | ✅ `GMAIL_USER` y `GMAIL_APP_PASSWORD` cargados · falta `GEMINI_API_KEY` |

> 🔒 Las claves se cargan directo en GitHub Secrets. Nunca se suben al repo ni se pegan en el chat.

---

## 1. Alertas de LinkedIn ✅

Se configuran desde la cuenta de LinkedIn de Abel; el agente no opera esa cuenta, solo lee los emails que LinkedIn envía. Conviene hacerlo **desde la computadora**.

### 1.1 Antes de empezar: que los emails lleguen al Gmail correcto

1. Entrar a https://www.linkedin.com/mypreferences/d/manage-email-addresses
2. Verificar que la dirección **principal** sea **la misma Gmail que se cargó en `GMAIL_USER`**. Si no lo es, agregarla, confirmarla y marcarla como principal.

### 1.2 Crear las alertas

| # | Búsqueda | Link |
|---|---|---|
| A | Product Manager · Argentina · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Manager&f_WT=2 |
| B | Product Owner · Argentina · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Owner&f_WT=2 |
| C | Product Manager · América Latina · Remoto (si LinkedIn ofrece la región) | mismo link que A |
| D | Product Owner · América Latina · Remoto (si LinkedIn ofrece la región) | mismo link que B |

1. **Abrir el link** con la sesión de LinkedIn iniciada.
2. **Poner la ubicación a mano** (el link no la fija: LinkedIn completa su propia ubicación, por ejemplo "Estados Unidos"):
   - Clic en la caja de ubicación (derecha) → borrar el texto → escribir `Argentina` (o `América Latina` / `Latin America` para C y D).
   - **Elegir la opción de la lista de sugerencias** con un clic (si solo se escribe y se presiona Enter, a veces no la toma).
   - Si para C y D no aparece una sugerencia de región, no crearlas: A y B ya cubren las ofertas remotas abiertas a Argentina, y las internacionales llegan por Himalayas.
3. **Revisar los filtros**: el botón **"En remoto"** tiene que estar **resaltado** (se puede perder al cambiar la ubicación). Si no lo está: **"Tipo de lugar de trabajo"** → tildar solo **"En remoto"** → **"Mostrar resultados"**.
4. No agregar otros filtros (experiencia, fecha, empresa): del resto se encarga el agente.
5. **Activar la alerta**: interruptor **"Activar alerta"** arriba de la lista de resultados. Si aparece una ventana, elegir **"Diariamente"** y **"Correo electrónico y notificación"**.

### 1.3 Revisar las alertas

1. Entrar a https://www.linkedin.com/jobs/jam/ (**Empleos → Alertas de empleo**).
2. Verificar que cada alerta diga la ubicación correcta (no "Estados Unidos").
3. En cada una, **"Editar"** → Frecuencia **"Diariamente"** → notificación con **correo electrónico** → **Guardar**.

### 1.4 Verificar que LinkedIn tenga permitido enviar esos emails

1. Entrar a https://www.linkedin.com/mypreferences/d/categories/email
2. En **"Búsqueda de empleo"**, verificar que **"Alertas de empleo"** esté **activado**.

### 1.5 Después

- Los primeros emails llegan en **1–2 días**, desde una dirección como `jobalerts-noreply@linkedin.com`. Pueden caer en **Promociones**: el agente los encuentra igual.
- **No borrar** esos emails. Archivarlos o dejarlos sin leer no afecta.
- Alertas más amplias (ej.: "Product Owner" en todo el mundo) también sirven: los filtros duros descartan las que no son contratables desde Argentina/LATAM.

### Alertas configuradas (2026-11-25)

- Product Manager · Argentina · Remoto
- Product Owner · Argentina · Remoto
- Product Owner · Todo el mundo (preexistente, se mantiene)

---

## 2. Contraseña de aplicación de Gmail ✅

1. Tener activada la verificación en 2 pasos: https://myaccount.google.com/signinoptions/twosv
2. Ir a https://myaccount.google.com/apppasswords → nombre `Agente Ofertas` → **Crear**.
3. Google muestra una contraseña de 16 letras (en 4 grupos). Copiarla directo al secret `GMAIL_APP_PASSWORD` (paso 4).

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

| Secret | Valor | Estado |
|---|---|---|
| `GMAIL_USER` | La dirección de Gmail completa | ✅ |
| `GMAIL_APP_PASSWORD` | La contraseña de aplicación del paso 2 | ✅ |
| `GEMINI_API_KEY` | Paso 3 | Pendiente |
| `OPENROUTER_API_KEY` | Opcional (respaldo): https://openrouter.ai/keys | Opcional |

Para correr en local, los mismos valores van en un archivo `.env` (está en `.gitignore`).
