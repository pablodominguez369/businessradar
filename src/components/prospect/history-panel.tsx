"use client";

import { useState } from "react";
import { CalendarClock, Mail, MessageSquare, Phone, Trash2, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { addActivity, addNote, addTask, deleteNote, setTaskDone } from "@/lib/crm/actions";

type TimelineItem =
  | { kind: "note"; id: string; body: string; at: string; author: string; mine: boolean }
  | { kind: "activity"; id: string; type: "call" | "email" | "meeting"; summary: string; at: string; author: string };

type Task = { id: string; title: string; dueAt: string | null; remindAt: string | null; done: boolean };

const ACTIVITY_ICONS = { call: Phone, email: Mail, meeting: Users } as const;
const ACTIVITY_LABELS = { call: "Llamada", email: "Email", meeting: "Reunión" } as const;
const dateFormat = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" });

export function HistoryPanel({
  companyId,
  stage,
  timeline,
  tasks,
  canEdit,
}: {
  companyId: string;
  stage: string;
  timeline: TimelineItem[];
  tasks: Task[];
  canEdit: boolean;
}) {
  const { run, isPending, error } = useAction();
  const [note, setNote] = useState("");
  const [activityType, setActivityType] = useState<"call" | "email" | "meeting">("call");
  const [summary, setSummary] = useState("");
  const [markContacted, setMarkContacted] = useState(stage === "pending");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Historial comercial</CardTitle>
        <CardDescription>Llamadas, emails, reuniones, notas y tareas de este prospecto.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <Tabs defaultValue="activity">
          <TabsList>
            <TabsTrigger value="activity">Actividad</TabsTrigger>
            <TabsTrigger value="note">Nota</TabsTrigger>
            <TabsTrigger value="task">Tarea</TabsTrigger>
          </TabsList>
          <TabsContent value="activity" className="grid gap-2">
            <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
              <NativeSelect aria-label="Tipo" value={activityType} onChange={(event) => setActivityType(event.target.value as typeof activityType)}>
                <option value="call">Llamada</option>
                <option value="email">Email</option>
                <option value="meeting">Reunión</option>
              </NativeSelect>
              <Input placeholder="Resumen: con quién hablaste y qué quedó pendiente" value={summary} onChange={(event) => setSummary(event.target.value)} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {stage === "pending" ? (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={markContacted} onCheckedChange={(checked) => setMarkContacted(checked === true)} />
                  Pasar a “Contactado”
                </label>
              ) : (
                <span />
              )}
              <Button
                size="sm"
                disabled={!canEdit || isPending || !summary.trim()}
                onClick={() => run(() => addActivity({ companyId, type: activityType, summary, markContacted }), () => setSummary(""))}
              >
                Registrar
              </Button>
            </div>
          </TabsContent>
          <TabsContent value="note" className="grid gap-2">
            <Textarea placeholder="Escribe una nota interna" value={note} onChange={(event) => setNote(event.target.value)} />
            <Button
              size="sm"
              className="justify-self-end"
              disabled={!canEdit || isPending || !note.trim()}
              onClick={() => run(() => addNote({ companyId, body: note }), () => setNote(""))}
            >
              Añadir nota
            </Button>
          </TabsContent>
          <TabsContent value="task" className="grid gap-2">
            <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
              <Input placeholder="Ej. Llamar para enseñar la propuesta" value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} />
              <Input type="datetime-local" aria-label="Fecha límite y recordatorio" value={taskDue} onChange={(event) => setTaskDue(event.target.value)} />
            </div>
            <Button
              size="sm"
              className="justify-self-end"
              disabled={isPending || !taskTitle.trim()}
              onClick={() =>
                run(
                  () => addTask({ title: taskTitle, companyId, dueAt: taskDue || undefined, remindAt: taskDue || undefined }),
                  () => {
                    setTaskTitle("");
                    setTaskDue("");
                  },
                )
              }
            >
              Crear tarea
            </Button>
          </TabsContent>
        </Tabs>
        {error && <p className="text-sm text-destructive">{error}</p>}

        {tasks.length > 0 && (
          <div className="grid gap-2">
            <h3 className="text-sm font-medium">Tareas</h3>
            {tasks.map((task) => {
              const overdue = !task.done && task.dueAt && new Date(task.dueAt) < new Date();
              return (
                <label key={task.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={task.done} onCheckedChange={(checked) => run(() => setTaskDone(task.id, checked === true))} />
                  <span className={task.done ? "text-muted-foreground line-through" : undefined}>{task.title}</span>
                  {task.dueAt && (
                    <span className={`ml-auto flex items-center gap-1 text-xs ${overdue ? "text-destructive" : "text-muted-foreground"}`}>
                      <CalendarClock className="size-3.5" />
                      {dateFormat.format(new Date(task.dueAt))}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        )}

        <ol className="grid gap-4 border-l pl-4">
          {timeline.length === 0 && <li className="text-sm text-muted-foreground">Todavía no hay actividad.</li>}
          {timeline.map((item) => {
            const Icon = item.kind === "note" ? MessageSquare : ACTIVITY_ICONS[item.type];
            return (
              <li key={`${item.kind}-${item.id}`} className="relative grid gap-1 text-sm">
                <span className="absolute top-0.5 -left-[25px] flex size-4 items-center justify-center rounded-full bg-card">
                  <Icon className="size-3.5 text-primary" />
                </span>
                <p className="text-xs text-muted-foreground">
                  {item.kind === "note" ? "Nota" : ACTIVITY_LABELS[item.type]} · {item.author} · {dateFormat.format(new Date(item.at))}
                </p>
                <p className="whitespace-pre-wrap">{item.kind === "note" ? item.body : item.summary}</p>
                {item.kind === "note" && item.mine && (
                  <button
                    type="button"
                    className="flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => run(() => deleteNote(item.id, companyId))}
                  >
                    <Trash2 className="size-3" />
                    Borrar
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
