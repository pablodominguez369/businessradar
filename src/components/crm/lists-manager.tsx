"use client";

import { useState } from "react";
import { CalendarX, Trash2, UserPlus, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { useAction } from "@/hooks/use-action";
import { createList, deleteList, shareList, unshareList, updateListExpiry } from "@/lib/crm/actions";

export type ListView = {
  id: string;
  name: string;
  description: string | null;
  kind: string;
  expiresAt: string | null;
  ownerName: string;
  isOwner: boolean;
  canManage: boolean;
  itemCount: number;
  members: Array<{ userId: string; name: string; permission: "view" | "edit" }>;
};

const KIND_LABELS: Record<string, string> = { sector: "Por sector", city: "Por ciudad", service: "Por servicio", custom: "Personalizada" };

function CreateListForm() {
  const { run, isPending, error } = useAction();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"sector" | "city" | "service" | "custom">("custom");
  const [expiresAt, setExpiresAt] = useState("");

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Nueva lista</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-[1fr_180px_180px_auto] sm:items-end">
        <div className="grid gap-2">
          <Label htmlFor="list-name">Nombre</Label>
          <Input id="list-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej. Restaurantes Jerez centro" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="list-kind">Tipo</Label>
          <NativeSelect id="list-kind" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
            {Object.entries(KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="list-expiry">Caducidad (opcional)</Label>
          <Input id="list-expiry" type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} />
        </div>
        <Button
          disabled={isPending || !name.trim()}
          onClick={() =>
            run(
              () => createList({ name, kind, expiresAt: expiresAt || undefined }),
              () => {
                setName("");
                setExpiresAt("");
              },
            )
          }
        >
          Crear
        </Button>
        {error && <p className="text-sm text-destructive sm:col-span-4">{error}</p>}
      </CardContent>
    </Card>
  );
}

function ListCard({ list, users }: { list: ListView; users: Array<{ id: string; name: string }> }) {
  const { run, isPending, error } = useAction();
  const [shareWith, setShareWith] = useState("");
  const [permission, setPermission] = useState<"view" | "edit">("view");
  const expired = list.expiresAt && new Date(list.expiresAt) < new Date();
  const candidates = users.filter((user) => !list.members.some((member) => member.userId === user.id));

  return (
    <Card className="gap-4">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>{list.name}</CardTitle>
            <CardDescription>
              {KIND_LABELS[list.kind] ?? list.kind} · {list.itemCount} prospectos · de {list.isOwner ? "ti" : list.ownerName}
            </CardDescription>
          </div>
          {list.canManage && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Borrar lista"
              disabled={isPending}
              onClick={() => {
                if (window.confirm(`¿Borrar la lista "${list.name}"? Los prospectos no se borran.`)) run(() => deleteList(list.id));
              }}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <CalendarX className="size-4 text-muted-foreground" />
          {list.canManage ? (
            <Input
              type="date"
              aria-label="Caducidad"
              className="h-8 w-44"
              defaultValue={list.expiresAt?.slice(0, 10) ?? ""}
              onBlur={(event) => {
                const value = event.target.value || null;
                if (value !== (list.expiresAt?.slice(0, 10) ?? null)) run(() => updateListExpiry(list.id, value));
              }}
            />
          ) : (
            <span>{list.expiresAt ? new Date(list.expiresAt).toLocaleDateString("es-ES") : "Sin caducidad"}</span>
          )}
          {expired && <Badge variant="warning">Caducada: los miembros ya no tienen acceso</Badge>}
        </div>

        <div className="grid gap-2">
          <p className="text-xs text-muted-foreground">Compartida con</p>
          {list.members.length === 0 && <p className="text-muted-foreground">Nadie todavía.</p>}
          {list.members.map((member) => (
            <div key={member.userId} className="flex items-center justify-between gap-2">
              <span>
                {member.name} <span className="text-muted-foreground">· {member.permission === "edit" ? "puede editar" : "solo lectura"}</span>
              </span>
              {list.canManage && (
                <button
                  type="button"
                  aria-label={`Quitar acceso a ${member.name}`}
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() => run(() => unshareList(list.id, member.userId))}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          ))}
          {list.canManage && candidates.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <NativeSelect aria-label="Usuario" value={shareWith} onChange={(event) => setShareWith(event.target.value)} className="h-8 min-w-40 text-xs">
                <option value="">Compartir con…</option>
                {candidates.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect aria-label="Permiso" value={permission} onChange={(event) => setPermission(event.target.value as "view" | "edit")} className="h-8 text-xs">
                <option value="view">Solo lectura</option>
                <option value="edit">Puede editar</option>
              </NativeSelect>
              <Button size="sm" variant="outline" disabled={!shareWith || isPending} onClick={() => run(() => shareList(list.id, shareWith, permission), () => setShareWith(""))}>
                <UserPlus />
                Compartir
              </Button>
            </div>
          )}
        </div>
        {error && <p className="text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

export function ListsManager({ lists, users }: { lists: ListView[]; users: Array<{ id: string; name: string }> }) {
  return (
    <div className="grid gap-4">
      <CreateListForm />
      {lists.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tienes listas. Crea una para agrupar prospectos por sector, ciudad o servicio.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {lists.map((list) => (
            <ListCard key={list.id} list={list} users={users} />
          ))}
        </div>
      )}
    </div>
  );
}
