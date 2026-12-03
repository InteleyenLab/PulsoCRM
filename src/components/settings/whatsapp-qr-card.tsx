"use client";

import { useEffect, useState, useCallback } from "react";
import Image from "next/image";
import { CheckCircle2, QrCode, RefreshCw, AlertCircle, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type QrData = {
  state: "open" | "connecting" | "close" | "offline";
  user?: string | null;
  qr?: string | null;
  error?: string;
};

export function WhatsappQrCard() {
  const [data, setData] = useState<QrData>({ state: "connecting" });
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/settings/whatsapp/qr", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      } else {
        setData({ state: "offline" });
      }
    } catch {
      setData({ state: "offline" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchStatus();
      }
    }, 3500);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  async function handleDisconnect() {
    if (!confirm("¿Estás seguro de que deseas desconectar este WhatsApp?")) return;
    setDisconnecting(true);
    try {
      await fetch("/api/settings/whatsapp/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      await fetchStatus();
    } catch (e) {
      console.error(e);
    } finally {
      setDisconnecting(false);
    }
  }

  if (loading && !data.qr && data.state !== "open") {
    return (
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <QrCode className="h-5 w-5 text-primary" />
            Conectar WhatsApp
          </CardTitle>
          <CardDescription>Cargando estado de la conexión…</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  // Estado: CONECTADO
  if (data.state === "open") {
    const rawNumber = data.user ? data.user.split("@")[0]?.split(":")[0] : "";
    const formatted = rawNumber ? `+${rawNumber}` : "Número conectado";

    return (
      <Card className="border-success-soft bg-success-tint/40 shadow-sm">
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-full bg-success/10 p-2 text-success">
                <CheckCircle2 className="h-6 w-6 text-success" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold text-foreground">
                    WhatsApp Vinculado
                  </h3>
                  <Badge variant="success">Activo</Badge>
                </div>
                <p className="mt-1 text-sm font-medium text-foreground/90">
                  {formatted}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Conexión directa por Código QR lista para enviar y recibir mensajes en tiempo real.
                </p>
              </div>
            </div>
            <div>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={disconnecting}
                onClick={handleDisconnect}
              >
                {disconnecting ? "Desconectando…" : "Desconectar número"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Estado: DESCONECTADO (Muestra el Código QR)
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">Vincular WhatsApp con Código QR</CardTitle>
          </div>
          <Badge variant="outline" className="text-xs">
            {data.state === "offline" ? "Iniciando servicio..." : "Esperando escaneo"}
          </Badge>
        </div>
        <CardDescription>
          Escanea el código QR desde tu teléfono para vincular tu WhatsApp de forma directa y automática.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid md:grid-cols-2 gap-8 items-center">
          {/* Instrucciones paso a paso */}
          <div className="space-y-4 text-sm text-foreground/80">
            <div className="flex items-start gap-3">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                1
              </div>
              <p>
                Abre <strong>WhatsApp</strong> en tu teléfono celular.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                2
              </div>
              <p>
                Toca en <strong>Menú ⋮</strong> (Android) o <strong>Configuración ⚙</strong> (iPhone) y selecciona <strong>Dispositivos vinculados</strong>.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                3
              </div>
              <p>
                Toca en <strong>Vincular un dispositivo</strong> y apunta tu cámara al código QR de la derecha.
              </p>
            </div>

            <div className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground flex items-center gap-2 mt-4">
              <Smartphone className="h-4 w-4 shrink-0 text-primary" />
              <span>La vinculación es automática. No necesitas recargar ni salir de esta página.</span>
            </div>
          </div>

          {/* Caja con el Código QR */}
          <div className="flex flex-col items-center justify-center p-6 bg-muted/20 border rounded-xl">
            {data.qr ? (
              <div className="p-3 bg-white rounded-lg shadow-sm border border-slate-200">
                <Image
                  src={data.qr}
                  alt="Código QR de WhatsApp"
                  width={220}
                  height={220}
                  unoptimized
                  className="rounded"
                />
              </div>
            ) : data.state === "offline" ? (
              <div className="flex flex-col items-center justify-center h-[220px] text-center p-4">
                <AlertCircle className="h-10 w-10 text-amber-500 mb-2" />
                <p className="text-sm font-medium">Iniciando el puente de WhatsApp…</p>
                <p className="text-xs text-muted-foreground mt-1">El código aparecerá en un momento.</p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-[220px] text-center p-4">
                <RefreshCw className="h-8 w-8 animate-spin text-primary mb-2" />
                <p className="text-sm font-medium">Generando nuevo código QR…</p>
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-4 flex items-center gap-1.5">
              <RefreshCw className="h-3 w-3 animate-spin" />
              Se actualiza en tiempo real
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
