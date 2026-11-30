import React, { useEffect, useRef, useState } from "react";
import { Plus, Columns3 } from "lucide-react";
import KanbanList from "../kanban/KanbanList.jsx";
import "../kanban/KanbanBoard.css";
import { getReceivedProject, mutateReceivedTask } from "./projectSharingService.js";

function duration(task, now) {
  const started = Date.parse(task.timer_started_at || "");
  const running = task.status === "doing" && !task.is_paused && Number.isFinite(started);
  const seconds = Math.max(0, Number(task.elapsed_seconds || 0) +
    (running ? Math.max(0, Math.floor((now - started) / 1000)) : 0));
  if (task.status === "todo" && !seconds) return "Sin iniciar";
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
}

export default function SharedKanbanEditor({ projectId, boardId, role }) {
  const editable = role === "edit";
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editHours, setEditHours] = useState("");
  const [now, setNow] = useState(Date.now());
  const sessionRef = useRef(null);

  useEffect(() => {
    const session = { active: true, mutating: false, reading: false, seq: 0 };
    sessionRef.current = session;
    setBoard(null);
    setLoading(true);
    setReadError("");
    setError("");
    setBusy(false);
    setEditing(null);
    setDeleting(null);

    async function refresh(force = false) {
      if (!session.active || session.mutating || (session.reading && !force)) return;
      const id = ++session.seq;
      session.reading = true;
      try {
        const data = await getReceivedProject(projectId, "kanban", boardId);
        if (!data || data.id !== boardId || !Array.isArray(data.tasks)) throw new Error("Tablero no disponible");
        if (!session.active || id !== session.seq) return;
        setBoard(data);
        setReadError("");
      } catch {
        if (!session.active || id !== session.seq) return;
        setBoard(null);
        setReadError("No se pudo consultar el tablero. Comprueba la conexión y tu acceso.");
      } finally {
        if (session.active && id === session.seq) {
          session.reading = false;
          setLoading(false);
        }
      }
    }
    session.refresh = refresh;
    const visibleRefresh = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    void refresh();
    const poll = window.setInterval(visibleRefresh, 2000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    window.addEventListener("focus", visibleRefresh);
    document.addEventListener("visibilitychange", visibleRefresh);
    return () => {
      session.active = false;
      clearInterval(poll);
      clearInterval(clock);
      window.removeEventListener("focus", visibleRefresh);
      document.removeEventListener("visibilitychange", visibleRefresh);
    };
  }, [projectId, boardId, role]);

  async function mutate(action, task, data = {}) {
    const session = sessionRef.current;
    if (!editable || !board || !session?.active || session.mutating) return false;
    session.mutating = true;
    ++session.seq; // Ignore any read started before this mutation.
    setBusy(true);
    setError("");
    let saved = false;
    try {
      const result = await mutateReceivedTask(projectId, boardId, action, task?.id || null, data);
      if (result?.status !== "saved") throw new Error("No se confirmó el cambio.");
      saved = true;
    } catch (err) {
      if (session.active) setError(err.message || "No se pudo completar la operación.");
    } finally {
      if (session.active) {
        session.mutating = false;
        await session.refresh(true);
        if (session.active) setBusy(false);
      }
    }
    return saved && session.active;
  }

  function expectedState(task) {
    return {
      expected_status: task.status,
      expected_paused: task.is_paused,
      expected_started_at: task.timer_started_at
    };
  }
  async function create(event) {
    event.preventDefault();
    if (!newTitle.trim()) return;
    if (await mutate("create", null, { title: newTitle.trim() })) setNewTitle("");
  }
  function openEdit(task) {
    if (!editable || busy) return;
    setEditing(task);
    setEditTitle(task.title);
    setEditHours(task.estimated_minutes == null ? "" : String(task.estimated_minutes / 60));
  }
  async function saveEdit(event) {
    event.preventDefault();
    if (!editing || !editTitle.trim()) return;
    const hours = editHours.trim() === "" ? null : Number(editHours);
    const minutes = hours === null ? null : Math.round(hours * 60);
    if (minutes !== null && (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > 2147483647)) {
      setError("Introduce un tiempo estimado válido.");
      return;
    }
    if (await mutate("edit", editing, {
      title: editTitle.trim(), estimated_minutes: minutes,
      expected_title: editing.title, expected_minutes: editing.estimated_minutes
    })) setEditing(null);
  }

  if (loading) return <p role="status">Cargando tablero...</p>;
  if (!board) return <p className="kb-error" role="alert">{readError}</p>;

  return (
    <section className={"kb-root wps-shared-kanban" + (!editable ? " wps-readonly-kanban" : "")}>
      <header className="kb-heading wvm-heading">
        <div>
          <span className="kb-eyebrow">TABLERO KANBAN COMPARTIDO</span>
          <h1>{board.title}</h1>
          <p>{editable ? "Administra las tareas del tablero." : "Solo lectura"}</p>
        </div>
        <Columns3 size={22} aria-hidden="true"/>
      </header>
      {editable && (
        <form className="kb-create" onSubmit={create}>
          <input aria-label="Nombre de nueva tarea" maxLength={150} required
            placeholder="¿Qué necesitas hacer?" value={newTitle} disabled={busy}
            onChange={e => setNewTitle(e.target.value)}/>
          <button type="submit" disabled={busy || !newTitle.trim()}><Plus size={17}/> Añadir tarea</button>
        </form>
      )}
      {error && <div className="kb-error" role="alert">{error}</div>}
      <KanbanList
        tasks={board.tasks}
        formatTime={task => duration(task, now)}
        busy={busy || !editable}
        deletingId={deleting?.id || null}
        onStatus={(task, status) => mutate("status", task, { ...expectedState(task), status })}
        onPriority={(task, priority) => mutate("priority", task, { priority, expected_priority: task.priority })}
        onPause={task => mutate("pause", task, { ...expectedState(task), is_paused: !task.is_paused })}
        onEdit={openEdit}
        onDelete={task => { if (editable && !busy) setDeleting(task); }}
      />
      {editable && editing && (
        <div className="kb-modal-overlay" onMouseDown={e => { if (!busy && e.target === e.currentTarget) setEditing(null); }}>
          <form className="kb-modal wps-task-form" onSubmit={saveEdit} role="dialog" aria-modal="true" aria-label="Editar tarea">
            <h2>Editar tarea</h2>
            <label htmlFor="wps-task-title">Nombre</label>
            <input id="wps-task-title" value={editTitle} maxLength={150} required disabled={busy} onChange={e => setEditTitle(e.target.value)}/>
            <label htmlFor="wps-task-hours">Tiempo estimado (horas)</label>
            <input id="wps-task-hours" type="number" min="0" step="any" value={editHours} disabled={busy} onChange={e => setEditHours(e.target.value)}/>
            {error && <p className="kb-error" role="alert">{error}</p>}
            <div className="kb-modal-actions">
              <button type="button" disabled={busy} onClick={() => setEditing(null)}>Cancelar</button>
              <button type="submit" disabled={busy || !editTitle.trim()}>Guardar</button>
            </div>
          </form>
        </div>
      )}
      {editable && deleting && (
        <div className="kb-modal-overlay kb-delete-confirm">
          <div className="kb-delete-dialog" role="alertdialog" aria-modal="true" aria-label="Eliminar tarea">
            <h2>¿Eliminar tarea?</h2>
            <p>Se eliminará <strong>{deleting.title}</strong>. Esta acción no se puede deshacer.</p>
            {error && <p className="kb-error" role="alert">{error}</p>}
            <div className="kb-delete-actions">
              <button type="button" disabled={busy} onClick={() => setDeleting(null)}>Cancelar</button>
              <button type="button" disabled={busy} className="kb-delete-danger" onClick={async () => {
                if (await mutate("delete", deleting)) setDeleting(null);
              }}>Eliminar tarea</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
