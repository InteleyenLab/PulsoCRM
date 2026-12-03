"use client";

import { WhatsappQrCard } from "./whatsapp-qr-card";

/**
 * Conexión nativa y directa de WhatsApp por Código QR (sin salir de la opción).
 */
export function WhatsappWizard() {
  return (
    <div className="max-w-3xl space-y-6">
      <WhatsappQrCard />
    </div>
  );
}
