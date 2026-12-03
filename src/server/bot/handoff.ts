import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { publish } from "@/server/events/bus";

/**
 * Motivos por los que un cerebro externo devuelve la conversación a un humano.
 *
 * El catálogo es cerrado, pero se aplica con FALLBACK, nunca rechazando: un
 * motivo fuera de lista no puede costar el handoff. Un 422 aquí dejaría al bot
 * hablándole a alguien que acaba de pedir una persona — el peor final posible
 * de esa ruta. Del otro lado hay un LLM: tarde o temprano manda "porque se
 * enojó" en vez de "hostilidad".
 */

export const HANDOFF_REASONS = [
  "cliente",
  "modelo",
  "error",
  "ventana",
  "hostilidad",
] as const;

export type HandoffReason = (typeof HANDOFF_REASONS)[number];

export function toHandoffReason(raw: string | undefined | null): HandoffReason {
  const v = raw?.trim().toLowerCase() ?? "";
  return (HANDOFF_REASONS as readonly string[]).includes(v)
    ? (v as HandoffReason)
    : "modelo";
}

/**
 * Ejecuta el Handoff Humano de una conversación:
 * - Desactiva la IA (aiEnabled: false).
 * - Registra la fecha de handoff y el motivo tipado.
 * - Publica el evento SSE `conversation.updated` con { handoff: true }
 *   para disparar la alerta sonora y la notificación push en el CRM.
 */
export async function ejecutarHandoff({
  organizationId,
  conversationId,
  reason,
}: {
  organizationId: string;
  conversationId: string;
  reason?: string | null;
}): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .select({
      id: schema.conversation.id,
      handoffAt: schema.conversation.handoffAt,
    })
    .from(schema.conversation)
    .where(
      and(
        eq(schema.conversation.organizationId, organizationId),
        eq(schema.conversation.id, conversationId)
      )
    )
    .limit(1);

  const conv = rows[0];
  if (!conv) return false;

  const validReason = toHandoffReason(reason);
  if (!conv.handoffAt) {
    await db
      .update(schema.conversation)
      .set({
        aiEnabled: false,
        handoffAt: new Date(),
        handoffReason: validReason,
        updatedAt: new Date(),
      })
      .where(eq(schema.conversation.id, conv.id));

    publish(organizationId, {
      type: "conversation.updated",
      data: {
        conversation: {
          id: conv.id,
          handoff: true,
          reason: validReason,
        },
      },
    });
  }
  return true;
}

