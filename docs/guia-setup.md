# Guía de setup (una sola vez)

Cubre HU-01. Se usa en el H0 de la Fase 4. Nada de esto tiene costo ni pide medios de pago, salvo el paso 3.3 (Claude, pago por uso).

| # | Qué | Tiempo | Estado |
|---|---|---|---|
| 1 | Alertas de empleo en LinkedIn | ~10 min | ✅ Configuradas |
| 2 | Contraseña de aplicación de Gmail | ~3 min | ✅ Generada ("Agente Ofertas") |
| 3 | API key de Gemini | ~3 min | ✅ Cargada (proyecto propio) |
| 3.1 | API key de Groq (respaldo 2) | ~3 min | ✅ Cargada |
| 3.2 | GitHub Models (respaldo 1) | — | Nada que hacer por ahora (se prueba en el H5) |
| 3.3 | Claude (modelo principal, pago). OpenAI es opcional | ~10 min | ✅ Claude cargada; OpenAI no se usa |
| 4 | Secrets en GitHub | ~5 min | ✅ `GMAIL_USER`, `GMAIL_APP_PASSWORD` y `GEMINI_API_KEY` cargados |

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
   - **Elegir la opción de la lista de sugerencias** con un clic.
   - Si para C y D no aparece una sugerencia de región, no crearlas.
3. **Revisar los filtros**: el botón **"En remoto"** tiene que estar **resaltado**. Si no lo está: **"Tipo de lugar de trabajo"** → tildar solo **"En remoto"** → **"Mostrar resultados"**.
4. No agregar otros filtros: del resto se encarga el agente.
5. **Activar la alerta**: interruptor **"Activar alerta"** arriba de la lista. Si aparece una ventana, elegir **"Diariamente"** y **"Correo electrónico y notificación"**.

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
- Alertas más amplias (ej.: "Product Owner" en todo el mundo) también sirven: los filtros duros descartan las que no aplican.

### Alertas configuradas (2026-11-25)

- Product Manager · Argentina · Remoto
- Product Owner · Argentina · Remoto
- Product Owner · Todo el mundo (preexistente, se mantiene)

---

## 2. Contraseña de aplicación de Gmail ✅

1. Tener activada la verificación en 2 pasos: https://myaccount.google.com/signinoptions/twosv
2. Ir a https://myaccount.google.com/apppasswords → nombre `Agente Ofertas` → **Crear**.
3. Copiar la contraseña de 16 letras directo al secret `GMAIL_APP_PASSWORD`.

**Revocar:** en el mismo link, ícono de papelera junto a "Agente Ofertas".

> El proyecto `agente-ofertas` de Google Cloud ya no se usa. Se puede borrar desde https://console.cloud.google.com/iam-admin/settings → **Shut down**.

---

## 3. Gemini (capa gratuita) ✅

1. Crear la clave en https://aistudio.google.com/apikey ("Crear clave de API") en un **proyecto propio** para este agente (ej.: `agente-ofertas`), **sin** activar facturación. ✅ Abel ya la creó así.
2. La cuota gratuita es **por proyecto de Google Cloud**, no por clave. Por eso conviene que el proyecto sea solo de este agente.
3. Para ver el uso, entrar a https://aistudio.google.com/usage y **elegir arriba el proyecto de este agente**. Si se mira otro proyecto, se ve el consumo de los otros agentes.

Límites verificados de `gemini-3.6-flash`: **20 RPD, 5 RPM, 250K TPM** (por proyecto).

> **Privacidad:** en la capa gratuita, Google puede usar el contenido enviado para mejorar sus productos. Por eso el agente envía un perfil sin datos de contacto.

---

### 3.1 Groq (respaldo 2) ✅

1. Entrar a https://console.groq.com y crear una cuenta (se puede entrar con Google o GitHub). **No cargar tarjeta.**
2. Ir a https://console.groq.com/keys y tocar **"Create API Key"**. Ponerle de nombre `Agente Ofertas`.
3. Copiar la clave (empieza con `gsk_`). Solo se muestra una vez. No pegarla en el chat ni en el repo.
4. Cargarla como Secret `GROQ_API_KEY` (paso 4).
5. Los límites gratuitos de cada modelo se ven en https://console.groq.com/settings/limits.

### 3.2 GitHub Models (respaldo 1)

No requiere cuenta nueva: usa tu cuenta de GitHub. En el H5 se prueba si alcanza con el token propio de Actions (`GITHUB_TOKEN` con permiso `models: read`). Si no alcanza, se crea un token personal fine-grained con permiso **Models: read** en https://github.com/settings/personal-access-tokens y se carga como Secret `GH_MODELS_TOKEN`.

---

### 3.3 Claude (modelo principal) ✅ y OpenAI (opcional)

Pago por uso, sin abono. El saldo vence al año de la compra: cargar el mínimo.

**Claude (Anthropic)**
1. Crear la cuenta en https://console.anthropic.com.
2. En **Billing**, cargar el mínimo de crédito. **Dejar apagada la recarga automática.**
3. En **Settings → Limits** (o *Spend limits*), poner un tope mensual bajo (ej.: USD 5).
4. En **Settings → API Keys**, crear una clave llamada `Agente Ofertas`. Copiarla una sola vez.

**OpenAI**
1. Crear la cuenta en https://platform.openai.com.
2. En **Billing**, cargar USD 5 (el mínimo). **La recarga automática viene activada: apagarla.**
3. En **API keys**, crear una clave llamada `Agente Ofertas` (con permisos de solo el proyecto por defecto).

**En GitHub:** Settings → Secrets and variables → Actions → New repository secret: `ANTHROPIC_API_KEY` y `OPENAI_API_KEY`. Nunca pegar las claves en el chat.

## 4. Secrets en GitHub ✅

https://github.com/abellatuf/Agente-Busqueda-Ofertas-Laborales/settings/secrets/actions

| Secret | Valor | Estado |
|---|---|---|
| `GMAIL_USER` | La dirección de Gmail completa | ✅ |
| `GMAIL_APP_PASSWORD` | La contraseña de aplicación del paso 2 | ✅ |
| `GEMINI_API_KEY` | Paso 3 | ✅ |
| `GROQ_API_KEY` | Paso 3.1 | ✅ |
| `ANTHROPIC_API_KEY` | Paso 3.3 | ✅ |
| `GH_MODELS_TOKEN` | Paso 3.2, solo si el `GITHUB_TOKEN` no alcanza | — |

Para correr en local, los mismos valores van en un archivo `.env` (está en `.gitignore`).

## 5. Disparo diario a horario (H8, 2026-12-11)

El cron de GitHub largaba la corrida entre 8 y 17 horas tarde. Un Google Apps Script en tu cuenta la lanza cerca de las 7:45. El cron de GitHub queda de respaldo. Diseño en la [Fase 3](03-diseno-del-agente.md).

### 5.1 Token de GitHub (solo para lanzar corridas de este repo)

1. Entrá a https://github.com/settings/personal-access-tokens/new (token **fine-grained**).
2. **Token name:** `Disparador agente ofertas`. **Expiration:** _Custom_, un año desde hoy.
3. **Repository access:** _Only select repositories_ → `Agente-Busqueda-Ofertas-Laborales`.
4. **Permissions → Repository permissions → Actions:** _Read and write_. Nada más (GitHub agrega _Metadata: Read-only_ solo).
5. **Generate token** y copialo. GitHub no lo vuelve a mostrar. No lo pegues en el chat ni en el repo.

### 5.2 Proyecto de Apps Script

1. Entrá a https://script.google.com/home/projects/create con la misma cuenta de Gmail del agente.
2. Renombrá el proyecto: `Disparador agente ofertas`.
3. Borrá lo que trae `Código.gs` y pegá el contenido de [`scripts/disparador.gs`](../scripts/disparador.gs). Guardá.
4. **Configuración del proyecto** (engranaje, a la izquierda) → **Propiedades del script** → **Agregar propiedad**: nombre `GITHUB_TOKEN`, valor el token del paso 5.1. Guardá.

### 5.3 Probar y activar

1. Volvé al editor, elegí la función `dispararCorrida` y tocá **Ejecutar**. La primera vez Google pide permisos para "conectarse a un servicio externo": aceptalos (es tu propio script).
2. Si no hay error, en https://github.com/abellatuf/Agente-Busqueda-Ofertas-Laborales/actions aparece una corrida nueva de **Corrida diaria**, lanzada a mano. Es una corrida real, pero no repite emails.
3. Elegí la función `instalar` y tocá **Ejecutar** una vez. Google pide un permiso más (activadores).
4. En **Activadores** (reloj, a la izquierda) tiene que haber uno solo: `dispararCorrida`, diario, de 7 a 8.

**Si falla un día:** Google te manda un email con el error, y la corrida sale igual por el cron de GitHub, tarde. Un 401 en el error quiere decir que el token venció o se revocó: generá otro (5.1) y reemplazalo en las Propiedades del script.
