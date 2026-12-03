/**
 * Catálogo del proveedor de IA (Ajustes → IA). Sin imports de servidor: lo
 * leen también los componentes de cliente.
 *
 * Un preset es solo una ayuda para no escribir la `base_url` a mano. Lo que
 * identifica al proveedor en la base es la `base_url`: cualquier API
 * compatible con la de OpenAI sirve (OpenRouter, OpenAI, Groq, un vLLM
 * propio…), que es la única frontera con el LLM que admite la constitución.
 */

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api";
export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

export const AI_PROVIDERS = ["groq", "openrouter", "openai_compatible"] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number];

export const AI_STATUSES = [
  "active",
  "paused_invalid_token",
  "paused_no_credit",
] as const;
export type AiStatus = (typeof AI_STATUSES)[number];

export type AiProviderPreset = {
  id: AiProviderId;
  label: string;
  /** Fija en el preset; `null` = la escribe el dueño. */
  baseUrl: string | null;
  modelPlaceholder: string;
  tokenPlaceholder: string;
  recommendedModels?: { id: string; nombre: string }[];
};

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  groq: {
    id: "groq",
    label: "Groq",
    baseUrl: GROQ_BASE_URL,
    modelPlaceholder: "llama-3.3-70b-versatile",
    tokenPlaceholder: "gsk_…",
    recommendedModels: [
      { id: "llama-3.3-70b-versatile", nombre: "Llama 3.3 70B (Recomendado)" },
      { id: "llama-3.1-8b-instant", nombre: "Llama 3.1 8B Instant" },
      { id: "mixtral-8x7b-32768", nombre: "Mixtral 8x7B" },
      { id: "openai/gpt-oss-120b", nombre: "GPT OSS 120B" },
      { id: "openai/gpt-oss-20b", nombre: "GPT OSS 20B" },
      { id: "qwen/qwen3.8-27b", nombre: "Qwen 3.8 27B" },
    ],
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: OPENROUTER_BASE_URL,
    modelPlaceholder: "anthropic/claude-sonnet-4.5",
    tokenPlaceholder: "sk-or-…",
    recommendedModels: [
      { id: "anthropic/claude-sonnet-4.5", nombre: "Claude 3.5 Sonnet / 4.5" },
      { id: "openai/gpt-4o", nombre: "GPT-4o" },
      { id: "meta-llama/llama-3.3-70b-instruct", nombre: "Llama 3.3 70B Instruct" },
      { id: "deepseek/deepseek-chat", nombre: "DeepSeek V3" },
    ],
  },
  openai_compatible: {
    id: "openai_compatible",
    label: "Otro compatible con OpenAI",
    baseUrl: null,
    modelPlaceholder: "gpt-4.1-mini",
    tokenPlaceholder: "sk-…",
  },
};

export const AI_STATUS_LABEL: Record<AiStatus, string> = {
  active: "Activo",
  paused_invalid_token: "Pausado: llave rechazada",
  paused_no_credit: "Pausado: sin saldo",
};

/** A qué preset corresponde una base URL (la del entorno o una guardada). */
export function presetDeBaseUrl(baseUrl: string): AiProviderId {
  const root = apiRoot(baseUrl);
  if (root === apiRoot(GROQ_BASE_URL)) return "groq";
  if (root === apiRoot(OPENROUTER_BASE_URL)) return "openrouter";
  return "openai_compatible";
}

/**
 * La raíz `/v1` de una API OpenAI-compatible.
 *
 * La convención del repo es la base SIN `/v1` (`https://openrouter.ai/api`),
 * pero media internet publica la suya CON él (`https://api.groq.com/openai/v1`).
 * Se aceptan las dos: si ya termina en `/v1` no se duplica. Con la antigua
 * concatenación a ciegas, pegar la segunda daba `/v1/v1/chat/completions` y
 * un 404 que no explicaba nada.
 */
export function apiRoot(baseUrl: string): string {
  const sinBarra = baseUrl.trim().replace(/\/+$/, "");
  return /\/v1$/i.test(sinBarra) ? sinBarra : `${sinBarra}/v1`;
}

export function chatCompletionsUrl(baseUrl: string): string {
  return `${apiRoot(baseUrl)}/chat/completions`;
}

export function modelsUrl(baseUrl: string): string {
  return `${apiRoot(baseUrl)}/models`;
}

/** Los últimos 4 del token: lo único que viaja a la UI. */
export function last4(token: string): string {
  return token.slice(-4);
}
