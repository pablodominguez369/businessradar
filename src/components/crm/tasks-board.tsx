"use client";

import { useState } from "react";
import Link from "next/link";
import { BellRing, CalendarClock, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useAction } from "@/hooks/use-action";
import { addTask, deleteTask, setTaskDone } from "@/lib/crm/actions";

export type TaskView = {
  id: string;
  title: string;
  dueAt: string | null;
  remindAt: string | null;
  done: boolean;
  company: { id: string; name: string } | null;
};

const dateFormat = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" });

export function TasksBoard({ tasks }: { tasks: TaskView[] }) {
  const { run, isPending, error } = useAction();
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const now = new Date();
  const pending = tasks.filter((task) => !task.done);
  const reminders = pending.filter((task) => task.remindAt && new Date(task.remindAt) <= now);
  const done = tasks.filter((task) => task.done).slice(0, 20);

  const row = (task: TaskView) => {
    const overdue = !task.done && task.dueAt && new Date(task.dueAt) < now;
    return (
      <li key={task.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
        <Checkbox checked={task.done} onCheckedChange={(checked) => run(() => setTaskDone(task.id, checked === true))} aria-label="Completada" />
        <span className={task.done ? "text-muted-foreground line-through" : undefined}>{task.title}</span>
        {task.company && (
          <Link href={`/prospectos/${task.company.id}`} className="text-xs text-primary hover:underline">
            {task.company.name}
          </Link>
        )}
        <span className="ml-auto flex items-center gap-2">
          {task.dueAt && (
            <span className={`flex items-center gap-1 text-xs ${overdue ? "text-destructive" : "text-muted-foreground"}`}>
              <CalendarClock className="size-3.5" />
              {dateFormat.format(new Date(task.dueAt))}
            </span>
          )}
          <button type="button" aria-label="Borrar tarea" className="text-muted-foreground hover:text-destructive" onClick={() => run(() => deleteTask(task.id))}>
            <Trash2 className="size-4" />
          </button>
        </span>
      </li>
    );
  };

  return (
    <div className="grid gap-4">
      {reminders.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm">
          <BellRing className="mt-0.5 size-4 text-primary" />
          <div>
            <p className="font-medium">Recordatorios pendientes</p>
            <ul className="text-muted-foreground">
              {reminders.map((task) => (
                <li key={task.id}>{task.title}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <Card className="gap-4">
        <CardHeader>
          <CardTitle>Tareas pendientes ({pending.length})</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_220px_auto]">
            <Input placeholder="Nueva tarea" value={title} onChange={(event) => setTitle(event.target.value)} />
            <Input type="datetime-local" aria-label="Fecha y recordatorio" value={dueAt} onChange={(event) => setDueAt(event.target.value)} />
            <Button
              disabled={isPending || !title.trim()}
              onClick={() =>
                run(
                  () => addTask({ title, dueAt: dueAt || undefined, remindAt: dueAt || undefined }),
                  () => {
                    setTitle("");
                    setDueAt("");
                  },
                )
              }
            >
              Añadir
            </Button>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <ul className="divide-y">{pending.length ? pending.map(row) : <li className="py-2 text-sm text-muted-foreground">Nada pendiente.</li>}</ul>
        </CardContent>
      </Card>
      {done.length > 0 && (
        <Card className="gap-4">
          <CardHeader>
            <CardTitle className="text-base">Completadas recientemente</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">{done.map(row)}</ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
