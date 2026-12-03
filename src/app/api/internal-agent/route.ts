import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { scoped } from "@/lib/db/tenant";
import { resolveAiProvider } from "@/lib/ai/provider";
import { chatCompletionsUrl } from "@/lib/ai/presets";
import { renderKb } from "@/server/ai/prompts";
import { firmaValida, type EventoDespacho } from "@/server/brains/contract";
import {
  detectarAltaIntencionOCotizacion,
  extraerDatosClaveDeCliente,
  sanitizeMessagingText,
} from "@/lib/messaging-sanitizer";
import { moverEtapaPorElCerebro } from "@/server/bot/stage";
import { upsertFicha } from "@/server/bot/ficha";
import { ejecutarHandoff } from "@/server/bot/handoff";
import { sendText } from "@/server/inbox/send";

export const dynamic = "force-dynamic";

/**
 * Agente Interno Nativo para PulsoCRM.
 *
 * Implementa el flujo comercial optimizado para conversión:
 * - Clasifica intención: Preguntas frecuentes vs. Petición de cotización / Alta intención.
 * - Handoff humano automático cuando se piden cotizaciones masivas o precios fuera de catálogo.
 * - Mueve automáticamente el lead a 'Interesado' y captura requerimientos en la ficha.
 * - Sanitiza todo el copy para mensajería (sin tablas markdown ni títulos '#').
 * - Respuestas cortas (micro-copys de 2 a 3 líneas) orientadas a acción (CTA único).
 */
export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const sig = req.headers.get("x-vocero-signature");
    const botKey = process.env.BOT_API_KEY;

    // Validar firma si hay secreto configurado
    if (botKey && sig && !firmaValida(rawBody, botKey, sig)) {
      console.warn("[internal-agent] Firma de despacho inválida.");
      return Response.json({ ok: false, error: "invalid_signature" }, { status: 401 });
    }

    if (!rawBody.trim()) {
      return Response.json({ ok: true });
    }

    const data = JSON.parse(rawBody) as EventoDespacho & { type?: string };

    // Si es un evento de olvido (borrado de conversación), confirmar recibido
    if (data.type === "conversation.deleted") {
      return Response.json({ ok: true });
    }

    const messages = data.messages || [];
    if (messages.length === 0) {
      return Response.json({ ok: true });
    }

    const orgId = data.organization.id;
    const conversationId = data.conversation.id;
    const contactId = data.contact?.id;

    const db = getDb();

    // 1. Obtener perfil del agente
    const [perfil] = await db
      .select()
      .from(schema.agentProfile)
      .where(eq(schema.agentProfile.organizationId, orgId))
      .limit(1);

    // 2. Obtener base de conocimiento
    const kbEntries = await db
      .select()
      .from(schema.kbEntry)
      .where(eq(schema.kbEntry.organizationId, orgId));
    const kbText = renderKb(kbEntries);

    // 3. Obtener el texto del turno del cliente
    const ultimoTexto = messages
      .map((m) => m.text || "")
      .join(" ")
      .trim();

    // 4. Evaluar si pide humano, alta intención o provee datos clave del negocio
    const pideHumanoDirecto =
      /(hablar|comunicar|contactar)[\s\S]{0,40}?(asesor|humano|persona|alguien)|un asesor|atenci[oó]n humana|hablar con alguien/i.test(
        ultimoTexto
      );

    const intencion = detectarAltaIntencionOCotizacion(ultimoTexto);
    const datosClave = extraerDatosClaveDeCliente(ultimoTexto);
    const requiereHandoffInmediato = pideHumanoDirecto || intencion.esAltaIntencion;

    // Guardar enriquecimiento en la ficha si se detectaron datos clave
    if (contactId && (datosClave.tieneDatosClave || intencion.esAltaIntencion)) {
      const fichaPatch: Record<string, unknown> = {};
      if (datosClave.empresa) fichaPatch.empresa = datosClave.empresa;
      if (datosClave.ciudad) fichaPatch.ciudad = datosClave.ciudad;
      if (datosClave.direccion) fichaPatch.direccion = datosClave.direccion;
      if (datosClave.email) fichaPatch.email = datosClave.email;
      if (datosClave.volumen?.length) fichaPatch.volumen = datosClave.volumen.join(", ");
      if (datosClave.presupuestoEstimadoCents) {
        fichaPatch.presupuesto_estimado = datosClave.presupuestoEstimadoCents / 100;
      }
      if (intencion.esAltaIntencion) {
        fichaPatch.interes_detectado = intencion.itemsDetectados?.join(", ") || "Cotización general";
        fichaPatch.intencion = "alta";
      }
      fichaPatch.ultimo_requerimiento = ultimoTexto.slice(0, 300);
      fichaPatch.ultima_calificacion = new Date().toISOString();

      await upsertFicha({
        organizationId: orgId,
        contactId,
        ficha: fichaPatch,
      }).catch((e) => console.error("[internal-agent] Error actualizando ficha:", e));

      // Si se detectó presupuesto y el lead no tiene monto capturado, guardarlo en el lead
      if (datosClave.presupuestoEstimadoCents) {
        await db
          .update(schema.lead)
          .set({
            amountCents: datosClave.presupuestoEstimadoCents,
            currency: "COP",
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.lead.organizationId, orgId),
              eq(schema.lead.contactId, contactId)
            )
          )
          .catch((e) => console.error("[internal-agent] Error actualizando monto en lead:", e));
      }
    }

    if (requiereHandoffInmediato) {
      console.log(
        `[internal-agent] ⚡ Detectada alta intención/traspaso en conv ${conversationId}. Activando Handoff Automático...`
      );

      // A. Mover lead a "Interesado"
      await moverEtapaPorElCerebro({
        organizationId: orgId,
        conversationId,
        stage: "Interesado",
      }).catch((e) => console.error("[internal-agent] Error moviendo a Interesado:", e));

      // B. Enviar mensaje de transición empático con CTA de cierre ANTES de pausar la IA
      const itemsMencion = intencion.itemsDetectados?.length
        ? ` sobre ${intencion.itemsDetectados.slice(0, 3).join(", ")}`
        : "";

      const mensajeTransicion = pideHumanoDirecto
        ? perfil?.escalationRules ||
          "Entendido. En este momento te estoy transfiriendo con un asesor del equipo para que te atienda personalmente."
        : `¡Con gusto! He tomado nota de tu pedido${itemsMencion}.\n\nEn este momento te conecto con un asesor comercial para entregarte la cotización exacta y disponibilidad inmediata.\n\n¿Para qué ciudad o dirección sería la entrega?`;

      await sendText({
        conversationId,
        organizationId: orgId,
        text: sanitizeMessagingText(mensajeTransicion),
        aiGenerated: true,
      }).catch((e) => console.error("[internal-agent] Error enviando mensaje handoff:", e));

      // C. Ejecutar Handoff Humano Automático (pausa la IA y dispara alerta sonora + push al asesor)
      await ejecutarHandoff({
        organizationId: orgId,
        conversationId,
        reason: pideHumanoDirecto ? "cliente" : "modelo",
      }).catch((e) => console.error("[internal-agent] Error en handoff:", e));

      return Response.json({ ok: true, handoff: true });
    }

    // Regla de Auto-Progresión en el Embudo:
    // Si proporcionó datos clave (empresa, volumen, dirección) -> mover a "Interesado"
    // Si es consulta general/saludo -> mover a "En conversación"
    const etapaObjetivo = datosClave.tieneDatosClave ? "Interesado" : "En conversación";
    await moverEtapaPorElCerebro({
      organizationId: orgId,
      conversationId,
      stage: etapaObjetivo,
    }).catch(() => null);

    // 5. Resolver credenciales de IA (Groq u OpenRouter)
    const ai = await resolveAiProvider(orgId);
    if (!ai.ok) {
      console.warn("[internal-agent] Proveedor de IA no disponible:", ai.estado);
      return Response.json({ ok: true, note: "ai_not_ready" });
    }

    // 6. Historial reciente de la conversación
    const historialFilas = await db
      .select({
        direction: schema.message.direction,
        text: schema.message.text,
      })
      .from(schema.message)
      .where(
        scoped(
          schema.message.organizationId,
          orgId,
          eq(schema.message.conversationId, conversationId)
        )
      )
      .orderBy(desc(schema.message.createdAt))
      .limit(10);

    const historyMessages: { role: "user" | "assistant"; content: string }[] =
      historialFilas.reverse().map((m) => ({
        role: (m.direction === "in" ? "user" : "assistant") as "user" | "assistant",
        content: m.text || "",
      })).filter((m) => m.content.trim().length > 0);

    if (
      ultimoTexto &&
      (!historyMessages.length ||
        historyMessages[historyMessages.length - 1]?.content !== ultimoTexto)
    ) {
      historyMessages.push({ role: "user", content: ultimoTexto });
    }

    // 7. Construcción del Prompt con directivas de Micro-Copy y Región Colombia
    const systemPrompt = [
      `Eres ${perfil?.name || "Asistente Comercial"}, el asesor de atención al cliente de la empresa en Colombia.`,
      "UBICACIÓN Y MONEDA:\n" +
        "- Operamos en Colombia (código país +57, zona horaria America/Bogota).\n" +
        "- Todas las cotizaciones y montos son en Pesos Colombianos (COP). NUNCA uses MXN ni menciones otras monedas.",
      perfil?.tone
        ? `TONO:\n${perfil.tone}`
        : "TONO:\nProfesional, ágil, empático y adaptado a WhatsApp.",
      perfil?.instructions
        ? `INSTRUCCIONES DEL NEGOCIO:\n${perfil.instructions}`
        : "INSTRUCCIONES:\nAyuda al cliente con sus dudas sobre nuestros productos o servicios.",
      `INFORMACIÓN Y CONOCIMIENTO:\n${kbText}`,
      "DIRECTIVAS ESTRICTAS DE FORMATO Y COPYWRITING (MICRO-COPY):\n" +
        "1. PROHIBIDO usar tablas Markdown (|...|) o títulos con '#' ni líneas divisorias '---'. En WhatsApp estos caracteres se ven rotos.\n" +
        "2. Responde en párrafos cortos de máximo 2 o 3 líneas por idea. La gente en móvil no lee muros de texto.\n" +
        "3. Concluye SIEMPRE tu mensaje con UNA SOLA pregunta de cierre o llamada a la acción (CTA) para avanzar la venta.\n" +
        "4. Si el cliente pide una cotización masiva, descuentos por volumen o precios que no tienes en tu conocimiento, NO inventes precios ni prometas PDFs: dile que con gusto le estás transfiriendo con un asesor comercial humano para darle la cotización exacta ya mismo.",
    ]
      .filter(Boolean)
      .join("\n\n");

    // 8. Llamada a la API de LLM (Groq)
    const completionsUrl = chatCompletionsUrl(ai.provider.baseUrl);
    const llmRes = await fetch(completionsUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ai.provider.token}`,
      },
      body: JSON.stringify({
        model: ai.provider.model || "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: systemPrompt },
          ...historyMessages,
        ],
        temperature: 0.5,
        max_tokens: 350,
      }),
    });

    if (!llmRes.ok) {
      const errText = await llmRes.text().catch(() => "");
      console.error(`[internal-agent] Error del proveedor LLM (${llmRes.status}):`, errText);
      return Response.json({ ok: false, error: "llm_error" }, { status: 502 });
    }

    const completion = (await llmRes.json().catch(() => null)) as {
      choices?: { message?: { content?: string } }[];
    } | null;

    let reply = completion?.choices?.[0]?.message?.content?.trim() || "";
    if (!reply) {
      console.warn("[internal-agent] El LLM no devolvió contenido.");
      return Response.json({ ok: true, note: "empty_reply" });
    }

    // 9. Sanitización de copy para mensajería
    reply = sanitizeMessagingText(reply);

    // 10. Enviar respuesta directamente al canal con sendText (IA activa)
    await sendText({
      conversationId,
      organizationId: orgId,
      text: reply,
      aiGenerated: true,
    });
    console.log(`[internal-agent] ✅ Agente respondió a conversación ${conversationId}: "${reply.slice(0, 60)}..."`);

    // 11. Si la respuesta del modelo indica escalamiento a asesor:
    const respuestaIndicaEscalamiento =
      /(transfiero|comunico|paso|escala)[\s\S]{0,30}?(asesor|humano|equipo)|no dispongo del precio|te enviar[eé] un pdf/i.test(
        reply
      );

    if (respuestaIndicaEscalamiento) {
      console.log(
        `[internal-agent] La respuesta del modelo indica escalamiento a asesor. Activando handoff...`
      );
      await moverEtapaPorElCerebro({
        organizationId: orgId,
        conversationId,
        stage: "Interesado",
      }).catch(() => null);

      await ejecutarHandoff({
        organizationId: orgId,
        conversationId,
        reason: "modelo",
      }).catch(() => null);
    }

    return Response.json({ ok: true });
  } catch (err) {
    console.error("[internal-agent] Error procesando turno:", err);
    return Response.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
