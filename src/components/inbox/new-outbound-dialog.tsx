"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ExternalLink,
  Search,
  Send,
  UserPlus,
  X,
} from "lucide-react";
import type { ContactDto, TemplateDto } from "@/lib/types";
import { formatPhone } from "@/lib/utils";
import { ContactAvatar } from "@/components/avatar";
import { ChannelBadge } from "@/components/channel-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function countVariables(body: string): number {
  const found = new Set(
    Array.from(body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)).map((m) => m[1])
  );
  return found.size;
}

export function NewOutboundDialog({
  isOpen,
  onClose,
  onSelectConversation,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSelectConversation: (conversationId: string) => void;
}) {
  const [contacts, setContacts] = useState<ContactDto[]>([]);
  const [search, setSearch] = useState("");
  const [selectedContact, setSelectedContact] = useState<ContactDto | null>(null);
  const [templates, setTemplates] = useState<TemplateDto[] | null>(null);
  const [templateId, setTemplateId] = useState("");
  const [variables, setVariables] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modo creación de nuevo contacto
  const [creandoNuevo, setCreandoNuevo] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoTelefono, setNuevoTelefono] = useState("");
  const [guardandoContacto, setGuardandoContacto] = useState(false);

  // Cargar plantillas de WhatsApp
  useEffect(() => {
    if (!isOpen) return;
    void (async () => {
      const res = await fetch("/api/templates").catch(() => null);
      if (!res?.ok) {
        setTemplates([]);
        return;
      }
      const data = (await res.json()) as { templates: TemplateDto[] };
      const aprobadas = (data.templates || []).filter((t) => t.status === "approved");
      setTemplates(aprobadas);
      if (aprobadas[0]) setTemplateId(aprobadas[0].id);
    })();
  }, [isOpen]);

  // Buscar contactos
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(async () => {
      const q = search.trim();
      const res = await fetch(`/api/contacts?${q ? `q=${encodeURIComponent(q)}` : ""}`).catch(
        () => null
      );
      if (res?.ok) {
        const data = (await res.json()) as { contacts: ContactDto[] };
        setContacts(data.contacts || []);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [isOpen, search]);

  if (!isOpen) return null;

  const elegida = templates?.find((t) => t.id === templateId) ?? null;
  const nVars = elegida ? countVariables(elegida.body) : 0;

  // Renderizar preview de la plantilla con las variables sustituidas
  const renderPreview = () => {
    if (!elegida) return "";
    let preview = elegida.body;
    variables.forEach((val, i) => {
      preview = preview.replaceAll(`{{${i + 1}}}`, val?.trim() || `[Variable ${i + 1}]`);
    });
    return preview;
  };

  const handleCrearContacto = async () => {
    if (!nuevoNombre.trim() || !nuevoTelefono.trim()) return;
    setGuardandoContacto(true);
    setError(null);
    try {
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nuevoNombre.trim(),
          phone: nuevoTelefono.trim(),
        }),
      });
      const data = (await res.json()) as { id?: string; error?: { message?: string } };
      if (!res.ok || !data.id) {
        setError(data.error?.message || "No se pudo registrar el contacto.");
        return;
      }
      // Seleccionar el contacto creado
      const nuevo: ContactDto = {
        id: data.id,
        name: nuevoNombre.trim(),
        phone: nuevoTelefono.trim(),
        notes: null,
        stageName: "Nuevo",
        archivedAt: null,
        channel: "whatsapp",
      };
      setSelectedContact(nuevo);
      setCreandoNuevo(false);
      setNuevoNombre("");
      setNuevoTelefono("");
    } finally {
      setGuardandoContacto(false);
    }
  };

  const handleEnviar = async () => {
    if (!selectedContact) return;
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/contacts/${selectedContact.id}/start-conversation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          variables: nVars > 0 ? variables.slice(0, nVars) : undefined,
        }),
      });
      const data = (await res.json()) as { conversationId?: string; error?: { message?: string } };
      if (!res.ok || !data.conversationId) {
        setError(data.error?.message || "No se pudo enviar la plantilla.");
        return;
      }
      onSelectConversation(data.conversationId);
      onClose();
    } catch {
      setError("Error de conexión al enviar.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-overlay p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-border-strong bg-popover p-5 shadow-2xl text-popover-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-brand-ink" />
            <h3 className="text-base font-semibold">Nueva Conversación Outbound</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1 text-text-3 hover:bg-subtle hover:text-foreground"
            aria-label="Cerrar modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Paso 1: Selección o creación de contacto */}
        {!selectedContact ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-text-3">
                1. Selecciona o crea el destinatario
              </label>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setCreandoNuevo((v) => !v)}
              >
                <UserPlus className="mr-1 h-3.5 w-3.5" />
                {creandoNuevo ? "Buscar existentes" : "Nuevo contacto"}
              </Button>
            </div>

            {creandoNuevo ? (
              <div className="space-y-3 rounded-lg border border-border-strong bg-subtle p-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="outbound-nombre">
                    Nombre completo
                  </label>
                  <Input
                    id="outbound-nombre"
                    placeholder="Ej: Carlos Gómez"
                    value={nuevoNombre}
                    onChange={(e) => setNuevoNombre(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="outbound-tel">
                    Teléfono celular (WhatsApp con código país)
                  </label>
                  <Input
                    id="outbound-tel"
                    placeholder="Ej: +57 300 1234567"
                    value={nuevoTelefono}
                    onChange={(e) => setNuevoTelefono(e.target.value)}
                  />
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  disabled={!nuevoNombre.trim() || !nuevoTelefono.trim() || guardandoContacto}
                  onClick={handleCrearContacto}
                >
                  {guardandoContacto ? "Registrando…" : "Continuar con este contacto"}
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nombre, teléfono o empresa…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8"
                  />
                </div>

                <div className="max-h-56 overflow-y-auto divide-y rounded-lg border border-border-strong">
                  {contacts.length === 0 ? (
                    <p className="p-4 text-center text-xs text-text-3">
                      No se encontraron contactos. Puedes crear uno nuevo arriba.
                    </p>
                  ) : (
                    contacts.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedContact(c)}
                        className="flex w-full items-center gap-3 p-2.5 text-left transition-colors hover:bg-subtle focus-visible:bg-subtle"
                      >
                        <ContactAvatar name={c.name} seed={c.id} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {c.channel && <ChannelBadge channel={c.channel} className="h-3.5 w-3.5 rounded" />}
                            <span className="truncate text-sm font-medium">{c.name}</span>
                          </div>
                          <p className="text-xs text-text-3 font-mono">
                            {c.phone ? formatPhone(c.phone) : c.waIdentity || "Sin teléfono"}
                            {c.ficha?.empresa ? ` · ${String(c.ficha.empresa)}` : ""}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Paso 2: Contacto seleccionado + Plantilla de Meta */
          <div className="space-y-4">
            {/* Resumen del contacto */}
            <div className="flex items-center justify-between rounded-lg border bg-subtle p-3">
              <div className="flex items-center gap-3">
                <ContactAvatar name={selectedContact.name} seed={selectedContact.id} size="sm" />
                <div>
                  <p className="text-sm font-semibold">{selectedContact.name}</p>
                  <p className="text-xs font-mono text-text-3">
                    {selectedContact.phone ? formatPhone(selectedContact.phone) : selectedContact.waIdentity}
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-text-3 hover:text-foreground"
                onClick={() => setSelectedContact(null)}
              >
                Cambiar
              </Button>
            </div>

            {/* Selector de Plantilla */}
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-text-3">
                2. Plantilla aprobada de WhatsApp
              </label>

              {templates === null ? (
                <p className="text-xs text-text-3">Cargando plantillas de Meta…</p>
              ) : templates.length === 0 ? (
                <div className="space-y-2 rounded-lg border border-dashed border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <p>
                    WhatsApp Cloud API requiere iniciar conversaciones hacia clientes nuevos con una{" "}
                    <strong>plantilla aprobada</strong>, y actualmente no hay plantillas sincronizadas en estado aprobado.
                  </p>
                  <Link href="/settings/templates">
                    <Button size="sm" variant="outline" className="h-7 text-xs">
                      <ExternalLink className="mr-1 h-3 w-3" />
                      Gestionar plantillas
                    </Button>
                  </Link>
                </div>
              ) : (
                <>
                  <select
                    value={templateId}
                    onChange={(e) => {
                      setTemplateId(e.target.value);
                      setVariables([]);
                    }}
                    className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm"
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.language}) — {t.category}
                      </option>
                    ))}
                  </select>

                  {/* Variables requeridas */}
                  {nVars > 0 && (
                    <div className="space-y-2 rounded-lg border bg-card p-3">
                      <p className="text-xs font-medium text-text-2">
                        Completa las {nVars} {nVars === 1 ? "variable" : "variables"} requeridas:
                      </p>
                      {Array.from({ length: nVars }, (_, i) => (
                        <div key={i} className="space-y-1">
                          <label className="text-[11px] font-mono text-text-3">
                            Variable {`{{${i + 1}}}`}
                          </label>
                          <Input
                            placeholder={`Ej: ${i === 0 ? selectedContact.name : "Detalle"}`}
                            value={variables[i] || ""}
                            onChange={(e) => {
                              const next = [...variables];
                              next[i] = e.target.value;
                              setVariables(next);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Vista previa en vivo */}
                  {elegida && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-text-3">
                        Vista previa del mensaje
                      </span>
                      <div className="rounded-lg border bg-chat/40 p-3 text-xs leading-relaxed text-foreground whitespace-pre-wrap font-sans">
                        {renderPreview()}
                      </div>
                    </div>
                  )}

                  {/* Botón de envío */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t">
                    <Button variant="ghost" size="sm" onClick={onClose} disabled={enviando}>
                      Cancelar
                    </Button>
                    <Button
                      size="sm"
                      disabled={enviando || !templateId || variables.slice(0, nVars).some((v) => !v?.trim())}
                      onClick={handleEnviar}
                    >
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                      {enviando ? "Enviando plantilla…" : "Enviar plantilla y abrir chat"}
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
