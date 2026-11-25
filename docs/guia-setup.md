# Guía de setup (una sola vez)

Cubre HU-01. Se usa en el H0 de la Fase 4. Nada de esto tiene costo ni pide medios de pago.

| # | Qué | Tiempo | Estado |
|---|---|---|---|
| 1 | Alertas de empleo en LinkedIn | ~10 min | |
| 2 | Contraseña de aplicación de Gmail | ~3 min | ✅ Generada ("Agente Ofertas") |
| 3 | API key de Gemini | ~2 min (o reutilizar la de AgenteKPIs) | |
| 4 | Secrets en GitHub | ~5 min | ✅ `GMAIL_USER` y `GMAIL_APP_PASSWORD` cargados · falta `GEMINI_API_KEY` |

> 🔒 Las claves se cargan directo en GitHub Secrets. Nunca se suben al repo ni se pegan en el chat.

---

## 1. Alertas de LinkedIn

Se configuran desde la cuenta de LinkedIn de Abel; el agente no opera esa cuenta, solo lee los emails que LinkedIn envía. Conviene hacerlo **desde la computadora** (la app del celular muestra las opciones de otra forma).

### 1.1 Antes de empezar: que los emails lleguen al Gmail correcto

1. Entrar a https://www.linkedin.com/mypreferences/d/manage-email-addresses
2. Verificar que la dirección **principal** ("Primary" / "Principal") sea **la misma Gmail que se cargó en `GMAIL_USER`**. Si no lo es, agregarla, confirmarla desde el email que manda LinkedIn y marcarla como principal.

### 1.2 Crear las 4 alertas

Repetir estos pasos para cada link de la tabla:

| # | Búsqueda | Link |
|---|---|---|
| A | Product Manager · Argentina · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Manager&location=Argentina&f_WT=2 |
| B | Product Owner · Argentina · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Owner&location=Argentina&f_WT=2 |
| C | Product Manager · Latinoamérica · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Manager&location=Latin%20America&f_WT=2 |
| D | Product Owner · Latinoamérica · Remoto | https://www.linkedin.com/jobs/search/?keywords=Product%20Owner&location=Latin%20America&f_WT=2 |

1. **Abrir el link** con la sesión de LinkedIn iniciada.
2. **Revisar la barra de búsqueda** (arriba):
   - Caja de la izquierda: el cargo ("Product Manager" o "Product Owner").
   - Caja de la derecha: la ubicación ("Argentina" o "América Latina" / "Latin America"). Si LinkedIn muestra sugerencias al hacer clic, elegir la opción que dice solo el país o la región.
3. **Revisar los filtros** (la fila de botones debajo de la búsqueda):
   - El botón **"En remoto"** (o **"Tipo de lugar de trabajo: En remoto"**) tiene que aparecer **resaltado** (relleno verde o con un número "1").
   - Si no está resaltado: clic en **"Tipo de lugar de trabajo"** → tildar solo **"En remoto"** → **"Mostrar resultados"**.
   - No agregar otros filtros (experiencia, fecha, empresa): del resto se encarga el agente, y un filtro de más puede esconder ofertas buenas.
4. **Activar la alerta**: arriba de la lista de resultados (columna izquierda), junto al título de la búsqueda y la cantidad de resultados, hay un interruptor **"Activar alerta"** / **"Set alert"**. Hacer clic: pasa a verde/activado.
   - Si aparece una ventana con opciones de frecuencia, elegir **"Diariamente"** y **"Correo electrónico y notificación"**, y guardar.
5. Pasar al link siguiente.

### 1.3 Revisar frecuencia y canal de las 4 alertas

1. Entrar a https://www.linkedin.com/jobs/jam/ (**Empleos → Alertas de empleo**). Tienen que figurar las 4 búsquedas.
2. En cada una, clic en **"Editar"** (ícono de lápiz):
   - **Frecuencia:** "Diariamente".
   - **Recibir notificaciones por:** "Correo electrónico y notificación" (lo importante es que incluya **correo electrónico**).
   - **Guardar**.

### 1.4 Verificar que LinkedIn tenga permitido enviar esos emails

1. Entrar a https://www.linkedin.com/mypreferences/d/categories/email (**Configuración → Comunicaciones → Correo electrónico**).
2. Buscar la sección **"Búsqueda de empleo"** / **"Job seeking"**.
3. Verificar que **"Alertas de empleo"** / **"Job alerts"** esté **activado**.

### 1.5 Después

- Los primeros emails llegan en **1–2 días**, desde una dirección como `jobalerts-noreply@linkedin.com`. Pueden caer en la pestaña **Promociones** de Gmail: no importa, el agente los encuentra igual.
- **No borrar** esos emails: el agente los lee una vez por día. Archivarlos o dejarlos sin leer no afecta.
- Más adelante se pueden sumar búsquedas (ej.: "AI Product Manager", "Technical Product Manager") repitiendo el paso 1.2.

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
