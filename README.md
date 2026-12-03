# PulsoCRM

<p align="center">
  <strong>CRM multicanal self-hosted con bandeja en tiempo real, pipeline Kanban, Agente Comercial IA, notas de voz Ogg/Opus y Laboratorio Sandbox.</strong>
</p>

<p align="center">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-blue.svg" />
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-black.svg" />
  <img alt="TypeScript Strict" src="https://img.shields.io/badge/TypeScript-Strict-3178C6.svg" />
  <img alt="PostgreSQL 16" src="https://img.shields.io/badge/PostgreSQL-16-4169E1.svg" />
  <img alt="Self-Hosted" src="https://img.shields.io/badge/Deploy-Self--Hosted-0d5bff.svg" />
</p>

---

**PulsoCRM** es una plataforma comercial self-hosted enfocada en mensajería en tiempo real (WhatsApp Cloud API oficial y canales sociales opcionales vía bandera). Centraliza conversaciones, calificación de prospectos en Kanban, automatización comercial con IA, traspaso inteligente a humanos, medición de resultados y un Laboratorio Sandbox para evaluar al agente antes de atender clientes reales.

---

## Capacidades principales

- **Bandeja en tiempo real (SSE):** Mensajería instantánea sin recargar pantalla, notas internas del equipo invisibles al cliente, respuestas rápidas (`/atajo`), borradores por conversación, filtros de ventana por vencer y atajos de teclado.
- **Audio y multimedia nativo:** Grabación y envío de notas de voz transcodificadas a **Ogg/Opus** compatible con móviles WhatsApp, además de imágenes, documentos, vistas previas y almacenamiento local (`MEDIA_DIR`) o compatible con S3/R2 (`MEDIA_STORE=bucket`).
- **Agente Comercial IA y despacho:** Motor desacoplado de perfil comercial + base de conocimiento, activación por conversación, detección de intención alta con traspaso automático (*handoff*) a un asesor humano y soporte para proveedor LLM OpenRouter-compatible o agente externo vía `/api/bot/*`.
- **Pipeline Kanban y contactos:** Tablero visual arrastrable con historial auditado de etapas, prioridad del prospecto, importación masiva de contactos sin duplicados y seguimiento completo de origen.
- **Laboratorio Sandbox:** Simulador de clientes con personas guionadas y juez LLM automático para validar tono, conocimiento y reglas comerciales sin tocar la API real de Meta.
- **Resultados y atribución:** Analítica SQL de ventas, desempeño del agente, higiene de bandeja, origen por anuncio (Click-to-WhatsApp) y reporte opcional a Meta Conversions API (`ATRIBUCION=on`).
- **Agenda integrada (`AGENDA=on`):** Horarios, cálculo de disponibilidad y reservas con conectores de enlace fijo, Zoom o Google Calendar.
- **White-label, temas y PWA:** Identidad personalizable por organización (nombre, logotipo, color de acento, tipografía, densidad, tema claro/oscuro) e instalable como Progressive Web App.

---

## Arquitectura

```mermaid
flowchart LR
    WA["WhatsApp Cloud API / Canales"] -->|"Webhooks guardados + reintentos"| INGEST["Ingesta & Media (Ogg/Opus, S3/Disco)"]
    INGEST --> DB[("PostgreSQL 16 + Drizzle ORM")]
    INGEST -->|"SSE Bus in-process"| UI["Bandeja, Kanban, Resultados & Agenda"]
    INGEST -->|"Despacho firmado"| AGENT["Agente IA / Cerebro Externo (/api/bot/*)"]
    AGENT -->|"Respuesta o Handoff"| SEND["Pre-vuelo Ventana + Envío"]
    SEND --> WA
    LAB["Laboratorio Sandbox (Personas + Juez LLM)"] -.->|"is_test (nunca toca Meta)"| AGENT
```

---

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| **Framework** | Next.js 15 (App Router) + React 19 |
| **Lenguaje** | TypeScript estricto (`strict` + `noUncheckedIndexedAccess`) |
| **Base de datos y ORM** | PostgreSQL 16 + Drizzle ORM (migraciones SQL versionadas) |
| **Autenticación** | Better Auth + organizaciones (registro cerrado tras la primera organización) |
| **Validación** | Zod en entradas API, webhooks, configuración y respuestas de modelos |
| **Tiempo real** | Server-Sent Events (`GET /api/events`) sobre bus in-process |
| **Estilos y UI** | Tailwind CSS con tokens semánticos, temas claros/oscuros y soporte PWA |
| **Pruebas** | Vitest (unitarias y contratos) + guiones E2E |
| **Contenedor** | Docker multi-stage standalone (`ghcr.io/inteleyenlab/pulsocrm`) |

---

## Arranque local (Desarrollo)

```bash
# 1. Instalar dependencias
pnpm install

# 2. Levantar PostgreSQL local para desarrollo
docker compose -f docker-compose.dev.yml up -d postgres

# 3. Generar .env con secretos criptográficos (ajusta DATABASE_URL a localhost si corres pnpm dev fuera de Docker)
pnpm init-env

# 4. Verificar entorno y conexión a BD
pnpm doctor

# 5. Aplicar migraciones SQL
pnpm db:migrate

# 6. Iniciar servidor de desarrollo (http://localhost:3000)
pnpm dev
```

### Gates de verificación

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

---

## Despliegue en producción

La ruta recomendada usa `docker-compose.yml` con la imagen oficial o construcción local. Consulta la guía paso a paso en [`INSTALL-IA.md`](INSTALL-IA.md).

```bash
cp .env.example .env
# Configura APP_BASE_URL, DATABASE_URL, BETTER_AUTH_SECRET, ENCRYPTION_KEY y META_WEBHOOK_VERIFY_TOKEN
docker compose up -d
```

### Otras plataformas

Si prefieres desplegar en un PaaS administrado, el repositorio incluye manifiestos listos para usar:

- **Render:** [`render.yaml`](render.yaml) — Blueprint con servicio web Docker, disco persistente para adjuntos y base de datos PostgreSQL.
- **Fly.io:** [`fly.toml`](fly.toml) — Configuración de máquina, volumen persistente `pulso_data` y healthcheck en `/api/health`.
- **Railway:** [`railway.toml`](railway.toml) — Construcción desde `Dockerfile`, healthcheck y reinicio automático.

---

## Banderas opcionales

Las extensiones fuera del núcleo viajan desactivadas por defecto (responden `404` cuando están apagadas):

| Variable | Efecto al activar (`=on` / lista) |
|---|---|
| `AGENDA=on` | Activa pantalla de Citas, Ajustes → Agenda y endpoints de disponibilidad/reservas |
| `CHANNELS=whatsapp,instagram,messenger,tiktok` | Activa adaptadores adicionales y panel de estado por canal |
| `ATRIBUCION=on` | Almacena `ctwa_clid` y habilita reporte de conversiones a Meta CAPI |

---

## Seguridad y soberanía

- **Secretos cifrados en reposo:** Tokens de WhatsApp, claves de proveedor IA y secretos de webhooks se cifran con **AES-256-GCM** (`ENCRYPTION_KEY`) antes de persistirse y jamás se devuelven completos al navegador.
- **Aislamiento multi-tenant:** Toda tabla de dominio incluye `organization_id` y las consultas operan con alcance estricto por organización.
- **Guardarraíl Sandbox:** Las conversaciones del Laboratorio (`is_test = true`) bloquean cualquier intento de envío hacia APIs externas reales.
- **Cierre de registro:** Tras crear la primera organización administradora, el registro público se bloquea automáticamente salvo habilitación explícita con `ALLOW_SIGNUP`.

---

## Licencia

Distribuido bajo licencia **MIT**. Consulta el archivo [`LICENSE`](LICENSE) para conocer el texto completo y las atribuciones correspondientes.
