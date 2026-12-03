# Guía de instalación asistida — PulsoCRM

Esta guía está pensada para ejecutarse en un servidor Linux nuevo (VPS) o en Coolify / Docker Compose. Despliega **PulsoCRM** (`ghcr.io/inteleyenlab/pulsocrm:2.7.0`) con PostgreSQL 16.

> ¿Buscas Render, Fly.io o Railway? Revisa la sección **Otras plataformas** en el [`README.md`](README.md#otras-plataformas).

---

## 1. Requisitos mínimos

- VPS Ubuntu 22.04+ / Debian 12+ con al menos **2 vCPU**, **2 GB de RAM** y **20 GB de disco**.
- Un dominio o subdominio apuntando a la IP del servidor (por ejemplo `crm.tudominio.com`).
- Docker Engine y Docker Compose v2 instalados.

---

## 2. Preparar el proyecto y variables de entorno

```bash
git clone https://github.com/InteleyenLab/PulsoCRM.git pulso-crm
cd pulso-crm
cp .env.example .env
```

Genera los secretos obligatorios con `openssl`:

```bash
# BETTER_AUTH_SECRET
openssl rand -base64 32

# ENCRYPTION_KEY (exactamente 32 bytes en base64)
openssl rand -base64 32

# META_WEBHOOK_VERIFY_TOKEN
openssl rand -hex 24

# Contraseña segura de PostgreSQL
openssl rand -hex 20
```

Edita `.env` y ajusta al menos:

```env
PULSO_CRM_VERSION=2.7.0
APP_BASE_URL=https://crm.tudominio.com
DOMAIN=crm.tudominio.com

POSTGRES_USER=postgres
POSTGRES_PASSWORD=REEMPLAZA_CON_TU_PASSWORD
POSTGRES_DB=pulso
DATABASE_URL=postgresql://postgres:REEMPLAZA_CON_TU_PASSWORD@postgres:5432/pulso

BETTER_AUTH_SECRET=REEMPLAZA_CON_SECRET_DE_32_BYTES
ENCRYPTION_KEY=REEMPLAZA_CON_KEY_DE_32_BYTES_BASE64
META_WEBHOOK_VERIFY_TOKEN=REEMPLAZA_CON_TOKEN_HEX
META_GRAPH_API_VERSION=v25.0
```

### Variables opcionales recomendadas

- **Agente IA y Laboratorio:** configura la API key desde **Ajustes → IA** en la interfaz, o define `OPENROUTER_API_TOKEN` y `OPENROUTER_MODEL` como respaldo.
- **Puente WhatsApp QR (opcional, desarrollo/integración):** `WHATSAPP_BRIDGE_URL`, `WHATSAPP_BRIDGE_API_KEY`, `WHATSAPP_BRIDGE_INSTANCE`.
- **Banderas de funcionalidades:**
  - `AGENDA=on` para habilitar el módulo de citas y conectores de calendario.
  - `CHANNELS=whatsapp,instagram,messenger,tiktok` para habilitar canales sociales adicionales.
  - `ATRIBUCION=on` para habilitar atribución y reporte a Meta Conversions API (CAPI).

---

## 3. Levantar servicios con Docker Compose

```bash
docker compose up -d
```

Al iniciar el contenedor `app`, el entrypoint (`pulso-entrypoint.sh`) ejecuta automáticamente las migraciones SQL de `drizzle/` contra PostgreSQL antes de arrancar el servidor Next.js standalone en el puerto `3000`.

Verifica el estado:

```bash
docker compose ps
curl -fsS http://127.0.0.1:3000/api/health
```

La respuesta esperada incluye `"ok": true`.

---

## 4. Despliegue en Coolify

1. Crea un proyecto nuevo en Coolify y selecciona **Docker Compose** desde repositorio Git (`https://github.com/InteleyenLab/PulsoCRM`).
2. Usa `docker-compose.yml` como archivo base.
3. Carga las mismas variables de entorno obligatorias definidas en el paso 2 (en Coolify, apunta `APP_BASE_URL` al dominio HTTPS generado).
4. Configura el volumen persistente `pulso_data` para adjuntos (`/app/data/media`) y `pulso_pg` para PostgreSQL.
5. Despliega y verifica `/api/health`.

---

## 5. Primer arranque y conexión de canales

1. Abre `https://crm.tudominio.com/register` y crea la cuenta del primer propietario (el registro público se cierra automáticamente tras crear la primera organización).
2. En la guía de inicio (**Onboarding**):
   - Personaliza la marca y color de acento en **Ajustes → Marca**.
   - Conecta tu proveedor de IA en **Ajustes → IA**.
   - Configura WhatsApp Cloud API (o el puente configurado) en **Ajustes → WhatsApp**.
3. En Meta Developers, configura el webhook hacia:
   `https://crm.tudominio.com/api/webhooks/wa/<META_WEBHOOK_VERIFY_TOKEN>`
   con el mismo verify token configurado en `.env`.

---

## 6. Actualización

```bash
git pull origin main
docker compose pull
docker compose up -d
```

Las migraciones nuevas se aplican automáticamente al arrancar el contenedor.

---

## 7. Otras plataformas

Si prefieres desplegar en PaaS administrados con un clic o CLI, consulta la sección **Otras plataformas** en [`README.md`](README.md#otras-plataformas) con plantillas listas para Render (`render.yaml`), Fly.io (`fly.toml`) y Railway (`railway.toml`).
