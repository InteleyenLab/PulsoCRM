"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  BotOff,
  MessageSquareText,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import type { ContactDto } from "@/lib/types";
import { formatPhone } from "@/lib/utils";
import { ContactAvatar } from "@/components/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SOURCE_LABELS } from "@/server/contact-source";
import { priorityRank } from "@/server/leads/priority";
import { PriorityBadge } from "@/components/pipeline/priority-picker";
import { ChannelBadge } from "@/components/channel-badge";
import { CHANNEL_LABEL } from "@/lib/channels";
import { ImportContactsDialog } from "./import-contacts-dialog";
import { NewContactDialog } from "./new-contact-dialog";
import { StartConversation } from "./start-conversation";

export function ContactsClient() {
  const router = useRouter();
  const [contacts, setContacts] = useState<ContactDto[]>([]);
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState("all");
  const [channel, setChannel] = useState("all");
  const [stages, setStages] = useState<string[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<ContactDto | null>(null);
  const [creando, setCreando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [escribiendo, setEscribiendo] = useState<ContactDto | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Mismo rescate que en la Bandeja: lo tecleado antes de que hidrate el JS
  // se perdía en silencio. Ver conversation-list.tsx.
  useEffect(() => {
    const typed = inputRef.current?.value ?? "";
    if (typed) setQuery(typed);
  }, []);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/pipeline/stages").catch(() => null);
      if (!res?.ok) return;
      const data = (await res.json()) as { stages: { name: string }[] };
      setStages(data.stages.map((s) => s.name));
    })();
  }, []);

  const refetch = useCallback(async () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (stage !== "all") params.set("stage", stage);
    if (channel !== "all") params.set("channel", channel);
    if (showArchived) params.set("archived", "true");
    const res = await fetch(`/api/contacts?${params}`).catch(() => null);
    if (!res?.ok) return;
    const data = (await res.json()) as { contacts: ContactDto[] };
    // A quién llamar primero: alta arriba, sin prioridad al final. El orden lo
    // decide esta lista, no el servidor, porque es una preferencia de trabajo y
    // no un dato del contacto.
    setContacts(
      [...data.contacts].sort(
        (a, b) => priorityRank(a.priority ?? null) - priorityRank(b.priority ?? null)
      )
    );
  }, [query, stage, channel, showArchived]);

  useEffect(() => {
    const t = setTimeout(() => void refetch(), 250);
    return () => clearTimeout(t);
  }, [refetch]);

  async function patch(id: string, body: Record<string, unknown>) {
    await fetch(`/api/contacts/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    void refetch();
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[17px] font-bold tracking-tight">Contactos</h2>
          <Button size="sm" onClick={() => setCreando(true)}>
            <UserPlus className="mr-1.5 h-4 w-4" strokeWidth={1.8} />
            Nuevo contacto
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setImportando(true)}>
            <Upload className="mr-1.5 h-4 w-4" strokeWidth={1.8} />
            Importar
          </Button>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-primary"
            />
            Ver archivados
          </label>
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            aria-label="Filtrar por canal"
            className="h-9 rounded-md border border-input bg-card px-2 text-sm"
          >
            <option value="all">Todos los canales</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="instagram">Instagram</option>
            <option value="messenger">Messenger</option>
            <option value="tiktok">TikTok</option>
          </select>
          {stages.length > 0 && (
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              aria-label="Filtrar por etapa del embudo"
              className="h-9 rounded-md border border-input bg-card px-2 text-sm"
            >
              <option value="all">Toda etapa</option>
              {stages.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
          <div className="relative w-full sm:w-auto">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              ref={inputRef}
              placeholder="Buscar por nombre, teléfono, empresa o correo…"
              aria-label="Buscar contacto"
              defaultValue=""
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-8 sm:w-80"
            />
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {contacts.length === 0 ? (
          query.trim() || stage !== "all" ? (
            <EmptyState
              icon={Search}
              className="h-full"
              title="Sin resultados"
              description={
                <>
                  Nadie coincide con
                  {query.trim() ? ` «${query.trim()}»` : ""}
                  {query.trim() && stage !== "all" ? " en" : ""}
                  {stage !== "all" ? ` la etapa «${stage}»` : ""}.
                </>
              }
            />
          ) : (
            <EmptyState
              icon={Users}
              className="h-full"
              title="Sin contactos"
              description="Cada persona que escriba a tu WhatsApp quedará registrada aquí automáticamente."
            />
          )
        ) : (
          <ul className="space-y-2">
            {contacts.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-card px-3 py-3 sm:flex-nowrap sm:gap-x-4 sm:px-4"
              >
                <ContactAvatar name={c.name} seed={c.id} />
                {/* El 60% mínimo es lo que empuja los botones a su propio
                    renglón en el teléfono en vez de exprimir el nombre. */}
                <div className="min-w-[60%] flex-1 sm:min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {c.channel && (
                      <ChannelBadge
                        channel={c.channel}
                        className="h-4 w-4 rounded-[4px] shrink-0"
                      />
                    )}
                    <span className="truncate text-sm font-medium">
                      {c.name}
                    </span>
                    {c.priority && <PriorityBadge value={c.priority} />}
                    {c.stageName && (
                      <Badge variant="outline">{c.stageName}</Badge>
                    )}
                    {c.archivedAt && (
                      <Badge variant="secondary">Archivado</Badge>
                    )}
                    {c.aiPaused && (
                      <Badge
                        variant="warning"
                        title="El agente no le responde a este contacto: lo atiendes tú"
                      >
                        <BotOff className="mr-1 h-3 w-3" strokeWidth={1.8} />
                        Sin agente
                      </Badge>
                    )}
                    {/* Solo la fuente que alguien capturó: presentar una
                        deducción como dato la volvería un número inventado en
                        cuanto se cuente por fuente. */}
                    {c.source?.source === "capturada" && (
                      <Badge variant="secondary">
                        {SOURCE_LABELS[c.source.value]}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    {c.phone ? (
                      <span className="font-mono text-[11.5px]">{formatPhone(c.phone)}</span>
                    ) : (
                      <span className="font-mono text-[11px] text-text-3">
                        {c.waIdentity?.startsWith("ig:")
                          ? `@${c.waIdentity.slice(3)}`
                          : c.waIdentity?.startsWith("fb:")
                            ? `FB: ${c.waIdentity.slice(3)}`
                            : CHANNEL_LABEL[c.channel ?? "whatsapp"]}
                      </span>
                    )}
                    {Boolean(c.ficha?.empresa) && (
                      <span className="inline-flex items-center gap-1 rounded bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                        🏢 {String(c.ficha?.empresa)}
                      </span>
                    )}
                    {Boolean(c.ficha?.ciudad) && (
                      <span className="inline-flex items-center gap-1 rounded bg-subtle px-1.5 py-0.5 text-[11px] text-text-2">
                        📍 {String(c.ficha?.ciudad)}
                      </span>
                    )}
                    {Boolean(c.ficha?.email) && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-text-3">
                        ✉️ {String(c.ficha?.email)}
                      </span>
                    )}
                    {c.notes ? <span className="truncate text-text-3">· {c.notes.slice(0, 60)}</span> : null}
                  </div>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditing(c)}
                  >
                    Editar
                  </Button>
                  {/* A quien nunca escribió hay que abrirle la conversación con
                      una plantilla: es regla de Meta, no del CRM. */}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Escribir primero"
                    title="Escribir primero (con plantilla)"
                    onClick={() => setEscribiendo(c)}
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                  <Link href={`/inbox?contact=${c.id}`}>
                    <Button variant="ghost" size="icon" aria-label="Abrir conversación">
                      <MessageSquareText className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={c.archivedAt ? "Desarchivar" : "Archivar"}
                    onClick={() => void patch(c.id, { archived: !c.archivedAt })}
                  >
                    {c.archivedAt ? (
                      <ArchiveRestore className="h-4 w-4" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing && (
        <EditDialog
          contact={editing}
          onClose={() => setEditing(null)}
          onSave={async (patchBody) => {
            await patch(editing.id, patchBody);
            setEditing(null);
            void refetch();
          }}
        />
      )}

      {escribiendo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Escribir primero"
        >
          <div className="w-full max-w-md rounded-lg border bg-popover p-4 shadow-pop">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h3 className="font-semibold">
                Escribir a {escribiendo.name}
              </h3>
              <Button variant="ghost" size="sm" onClick={() => setEscribiendo(null)}>
                Cerrar
              </Button>
            </div>
            <StartConversation
              contactId={escribiendo.id}
              onStarted={() => {
                const contactId = escribiendo.id;
                setEscribiendo(null);
                // La Bandeja resuelve por CONTACTO (`?contact=`), no por
                // conversación: con `?conversation=` no seleccionaría nada.
                router.push(`/inbox?contact=${contactId}`);
              }}
            />
          </div>
        </div>
      )}

      {importando && (
        <ImportContactsDialog
          onClose={() => setImportando(false)}
          onImported={() => void refetch()}
        />
      )}

      {creando && (
        <NewContactDialog
          onClose={() => setCreando(false)}
          onCreated={() => {
            setCreando(false);
            void refetch();
          }}
          onOpenExisting={(contactId) => {
            setCreando(false);
            router.push(`/inbox?contact=${contactId}`);
          }}
        />
      )}
    </div>
  );
}

function EditDialog({
  contact,
  onClose,
  onSave,
}: {
  contact: ContactDto;
  onClose: () => void;
  onSave: (patch: Record<string, unknown>) => Promise<void>;
}) {
  const [name, setName] = useState(contact.name);
  const [phone, setPhone] = useState(contact.phone ?? "");
  const [source, setSource] = useState<string>(
    contact.source?.value && contact.source.value !== "desconocida"
      ? contact.source.value
      : ""
  );
  const [notes, setNotes] = useState(contact.notes ?? "");
  const [aiPaused, setAiPaused] = useState(contact.aiPaused ?? false);

  // Ficha (datos personales y de contacto)
  const initialFicha = (contact.ficha ?? {}) as Record<string, unknown>;
  const [email, setEmail] = useState(String(initialFicha.email ?? initialFicha.correo ?? ""));
  const [empresa, setEmpresa] = useState(String(initialFicha.empresa ?? initialFicha.company ?? ""));
  const [ciudad, setCiudad] = useState(String(initialFicha.ciudad ?? initialFicha.ubicacion ?? ""));

  // Campos adicionales libres de la ficha
  const standardFichaKeys = new Set(["email", "correo", "empresa", "company", "ciudad", "ubicacion"]);
  const extraEntries = Object.entries(initialFicha).filter(([k]) => !standardFichaKeys.has(k));
  const [customFields, setCustomFields] = useState<{ key: string; value: string }[]>(
    extraEntries.map(([k, v]) => ({ key: k, value: String(v ?? "") }))
  );
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [addingCustom, setAddingCustom] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleAddCustomField = () => {
    if (!newKey.trim()) return;
    setCustomFields((prev) => [...prev, { key: newKey.trim(), value: newValue.trim() }]);
    setNewKey("");
    setNewValue("");
    setAddingCustom(false);
  };

  const handleRemoveCustomField = (index: number) => {
    setCustomFields((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const fichaPatch: Record<string, unknown> = {};

      // Standard fields: email, empresa, ciudad
      const origEmail = String(initialFicha.email ?? initialFicha.correo ?? "");
      if (email.trim() !== origEmail) {
        fichaPatch.email = email.trim() || null;
      }
      const origEmpresa = String(initialFicha.empresa ?? initialFicha.company ?? "");
      if (empresa.trim() !== origEmpresa) {
        fichaPatch.empresa = empresa.trim() || null;
      }
      const origCiudad = String(initialFicha.ciudad ?? initialFicha.ubicacion ?? "");
      if (ciudad.trim() !== origCiudad) {
        fichaPatch.ciudad = ciudad.trim() || null;
      }

      // Custom fields
      for (const field of customFields) {
        if (field.key) {
          fichaPatch[field.key] = field.value || null;
        }
      }
      // Check for removed custom fields
      for (const [origKey] of extraEntries) {
        if (!customFields.some((f) => f.key === origKey)) {
          fichaPatch[origKey] = null;
        }
      }

      const patchPayload: Record<string, unknown> = {
        name: name.trim(),
        phone: phone.trim() || null,
        notes,
        source: source || null,
        ...(aiPaused !== (contact.aiPaused ?? false) ? { aiPaused } : {}),
      };

      if (Object.keys(fichaPatch).length > 0) {
        patchPayload.ficha = fichaPatch;
      }

      await onSave(patchPayload);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-overlay p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl border bg-popover p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <h3 className="text-base font-semibold text-foreground">Editar contacto</h3>
          <span className="text-xs text-text-3 font-mono">ID: {contact.id.slice(0, 10)}…</span>
        </div>

        <div className="space-y-4">
          {/* Nombre y Teléfono */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-text-3" htmlFor="edit-name">
                Nombre completo *
              </label>
              <Input
                id="edit-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre del contacto"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-text-3" htmlFor="edit-phone">
                Teléfono (WhatsApp)
              </label>
              <Input
                id="edit-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 573005755213"
              />
            </div>
          </div>

          {/* Origen del contacto */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-text-3" htmlFor="edit-source">
              Origen / Fuente del contacto
            </label>
            <select
              id="edit-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm"
            >
              <option value="">Sin especificar / Deducido</option>
              <option value="organico">Contenido orgánico</option>
              <option value="anuncio">Anuncio</option>
              <option value="referido">Referido</option>
              <option value="conocido">Conocido</option>
              <option value="otro">Otro</option>
            </select>
          </div>

          {/* Sección de Datos Personales y Ficha */}
          <div className="rounded-lg border bg-card/60 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-3">
                Datos de contacto y ficha personal
              </span>
              {!addingCustom && (
                <button
                  type="button"
                  onClick={() => setAddingCustom(true)}
                  className="flex items-center gap-1 rounded px-2 py-0.5 text-xs text-primary hover:bg-primary/10 transition-colors"
                >
                  <Plus className="h-3 w-3" />
                  Agregar campo libre
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs text-text-3" htmlFor="edit-email">Correo electrónico</label>
                <Input
                  id="edit-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ejemplo@correo.com"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-text-3" htmlFor="edit-empresa">Empresa / Negocio</label>
                <Input
                  id="edit-empresa"
                  value={empresa}
                  onChange={(e) => setEmpresa(e.target.value)}
                  placeholder="Empresa o negocio"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs text-text-3" htmlFor="edit-ciudad">Ciudad / Ubicación</label>
                <Input
                  id="edit-ciudad"
                  value={ciudad}
                  onChange={(e) => setCiudad(e.target.value)}
                  placeholder="Ciudad o dirección"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Campos personalizados */}
            {customFields.length > 0 && (
              <div className="pt-2 border-t space-y-2">
                <p className="text-[11px] font-medium text-text-3 uppercase">Campos personalizados</p>
                {customFields.map((field, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-28 shrink-0 truncate text-xs font-medium text-text-3 capitalize" title={field.key}>
                      {field.key}:
                    </span>
                    <Input
                      value={field.value}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomFields((prev) =>
                          prev.map((f, i) => (i === idx ? { ...f, value: val } : f))
                        );
                      }}
                      className="h-8 text-xs flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomField(idx)}
                      className="text-text-3 hover:text-destructive p-1 rounded transition-colors"
                      title="Eliminar campo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {addingCustom && (
              <div className="pt-2 border-t space-y-2">
                <p className="text-[11px] font-medium text-text-3">Nuevo campo personalizado</p>
                <div className="flex gap-2">
                  <Input
                    placeholder="Nombre (ej. Cargo)"
                    value={newKey}
                    onChange={(e) => setNewKey(e.target.value)}
                    className="h-8 text-xs w-1/3"
                  />
                  <Input
                    placeholder="Valor (ej. Gerente de compras)"
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    className="h-8 text-xs flex-1"
                  />
                  <Button size="sm" type="button" onClick={handleAddCustomField} className="h-8 text-xs">
                    Añadir
                  </Button>
                  <Button size="sm" variant="ghost" type="button" onClick={() => setAddingCustom(false)} className="h-8 text-xs">
                    Cancelar
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Notas internas */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-text-3" htmlFor="edit-notes">
              Notas internas
            </label>
            <Textarea
              id="edit-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalles de interés o notas internas del contacto..."
            />
          </div>

          {/* Opción de pausar agente */}
          <label className="flex items-start gap-2 text-sm pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={aiPaused}
              onChange={(e) => setAiPaused(e.target.checked)}
              className="mt-0.5 accent-primary"
            />
            <span>
              El agente no le responde a este contacto
              <span className="block text-[11px] text-text-3">
                Sus mensajes llegarán directamente a tu Bandeja para que los atiendas tú manualmente.
              </span>
            </span>
          </label>
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t pt-3">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            disabled={!name.trim() || saving}
            onClick={() => void handleSave()}
          >
            {saving ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </div>
    </div>
  );
}
