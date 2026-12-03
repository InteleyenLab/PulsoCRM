import { getDb } from "@/lib/db";
import { ingestInboundMessage } from "@/server/inbox/ingest";
import { applyStatusUpdate } from "@/server/inbox/status";
import { normalizeMx } from "@/lib/meta/client";

export const dynamic = "force-dynamic";

/**
 * Webhook de Evolution API para WhatsApp QR (Baileys).
 * Recibe eventos messages.upsert y messages.update.
 */
export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    if (!rawBody) return Response.json({ received: false });

    const payload = JSON.parse(rawBody);
    const event = payload.event;
    const data = payload.data;

    if (!data) return Response.json({ received: true });

    // Obtenemos la organización activa
    const db = getDb();
    const org = await db.query.organization.findFirst();
    if (!org) {
      console.warn("[evolution-webhook] No hay organización creada.");
      return Response.json({ received: false, error: "no_org" });
    }

    if (event === "messages.upsert") {
      const messages = Array.isArray(data) ? data : [data];

      for (const msg of messages) {
        const key = msg.key;
        if (!key || !key.remoteJid) continue;

        const remoteJid: string = key.remoteJid;
        // Ignorar estados y grupos
        if (remoteJid === "status@broadcast" || remoteJid.endsWith("@g.us")) {
          continue;
        }

        const phone = remoteJid.replace("@s.whatsapp.net", "").replace("@c.us", "");
        if (!phone) continue;

        // Mensaje entrante (del cliente)
        if (!key.fromMe) {
          // Ignorar mensajes de protocolo, sincronización o recibos técnicos
          if (
            !msg.message ||
            msg.message.protocolMessage ||
            msg.message.senderKeyDistributionMessage ||
            msg.message.keyExpirationMessage
          ) {
            continue;
          }

          const content =
            msg.message?.conversation ||
            msg.message?.extendedTextMessage?.text ||
            msg.message?.imageMessage?.caption ||
            msg.message?.videoMessage?.caption ||
            (msg.message?.imageMessage ? "[Imagen]" : null) ||
            (msg.message?.audioMessage ? "[Nota de voz]" : null) ||
            (msg.message?.documentMessage ? "[Documento]" : null);

          // Si no es un mensaje con contenido real visible para el usuario, ignorar
          if (!content) continue;

          const normalized = normalizeMx(phone);
          const pushName = msg.pushName || normalized;
          const timestamp = msg.messageTimestamp
            ? new Date(msg.messageTimestamp * 1000).toISOString()
            : new Date().toISOString();

          await ingestInboundMessage({
            organizationId: org.id,
            identity: {
              identity: normalized,
              phone: normalized,
              waUserId: null,
              profileName: pushName,
              channel: "whatsapp",
            },
            waMessageId: key.id,
            type: "text",
            text: content,
            timestamp,
          });

          console.log(`[evolution-webhook] Mensaje entrante procesado de ${normalized}: ${content}`);
        }
      }
    } else if (event === "messages.update") {
      // Actualizaciones de estado (leído, entregado)
      const updates = Array.isArray(data) ? data : [data];
      for (const item of updates) {
        const msgId = item.key?.id;
        const status = item.update?.status;
        if (msgId && status) {
          let newStatus: "delivered" | "read" | null = null;
          if (status === "READ" || status === 4 || status === 5) newStatus = "read";
          else if (status === "DELIVERY_ACK" || status === 3) newStatus = "delivered";

          if (newStatus) {
            await applyStatusUpdate(org.id, {
              id: msgId,
              status: newStatus,
              timestamp: String(Date.now()),
            });
          }
        }
      }
    }

    return Response.json({ received: true });
  } catch (err) {
    console.error("[evolution-webhook] Error procesando webhook:", err);
    return Response.json({ received: false, error: String(err) }, { status: 500 });
  }
}
