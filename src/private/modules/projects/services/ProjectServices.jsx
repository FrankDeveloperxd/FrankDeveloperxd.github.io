import { projectWorkspaceAction } from "../sharing/projectWorkspaceAccess.js";
import ProjectShareButton from "../sharing/ProjectShareButton.jsx";
import { X as WorkspaceCloseIcon } from "lucide-react";
// WORKSPACE USER ISOLATION V1
import {
  Columns3,
  NotebookPen,
  Plus
} from "lucide-react";

// PROJECT SERVICES LUCIDE ICONS V1
import { Pencil, Trash2, PenTool } from "lucide-react";

import {
  listarPizarras,
  crearPizarra,
  renombrarPizarra,
  eliminarPizarra
} from "../../pizarras/servicios/servicioPizarras.js";
import { getCachedProjectServices, saveCachedProjectServices } from "./projectServicesCache.js";
import React, { useEffect, useState } from "react";
import { supabase } from "../../../shared/services/client";
import { notifyWorkspace } from "../../../shared/notifications/WorkspaceToasts";
import "./ProjectServices.css";
import "../ProjectViewModes.css";
import ViewModeSelector from "../../../shared/components/view-mode/ViewModeSelector.jsx";
import useViewMode from "../../../shared/components/view-mode/useViewMode.js";

/* PROJECT TASK COUNTERS V1 */
/* PROJECT COUNTERS INSTANT CACHE V2 */
function readTaskCounts(ownerId, boardId) {
  try {
    const value = JSON.parse(
      sessionStorage.getItem(`workspace-counts:${ownerId}:${boardId}`) || "null"
    );
    return value &&
      Number.isInteger(value.todo) && value.todo >= 0 &&
      Number.isInteger(value.doing) && value.doing >= 0
        ? value
        : null;
  } catch {
    return null;
  }
}

function ProjectTaskCounters({
    boardId,
    ownerId,
    sharedProjectId
  }) {
  const [counts, setCounts] = useState(
    () => readTaskCounts(ownerId, boardId)
  );

  useEffect(() => {
    if (sharedProjectId) {
      let active = true;
      let running = false;

      async function refreshSharedCounts() {
        if (!active || running) return;
        if (document.visibilityState !== "visible") return;

        running = true;

        try {
          const board = await projectWorkspaceAction(
            sharedProjectId, "kanban", "read", boardId
          );

          if (active) {
            const tasks = board.tasks || [];

            setCounts({
              todo: tasks.filter(t => t.status === "todo").length,
              doing: tasks.filter(t => t.status === "doing").length
            });
          }
        } catch {
          if (active) setCounts(null);
        } finally {
          running = false;
        }
      }

      void refreshSharedCounts();

      const timer = setInterval(refreshSharedCounts, 5000);

      return () => {
        active = false;
        clearInterval(timer);
      };
    }

    let active = true;
    let revision = 0;
    let debounce;
    let subscribedOnce = false;

    setCounts(readTaskCounts(ownerId, boardId));

    async function loadCounts() {
      const request = ++revision;

      try {
        const results = await Promise.all(
          ["todo", "doing"].map(status =>
            supabase
              .from("workspace_tasks")
              .select("id", { count: "exact", head: true })
              .eq("board_id", boardId)
              .eq("owner_id", ownerId)
              .eq("status", status)
          )
        );

        if (!active || request !== revision) return;

        const failed = results.find(result => result.error);
        if (failed) {
          console.error("No se pudieron cargar los contadores:", failed.error);
          setCounts(readTaskCounts(ownerId, boardId));
          return;
        }

        const next = {
          todo: results[0].count ?? 0,
          doing: results[1].count ?? 0
        };

        try {
          sessionStorage.setItem(
            `workspace-counts:${ownerId}:${boardId}`,
            JSON.stringify(next)
          );
        } catch {
          // El conteo funciona aunque el almacenamiento no esté disponible.
        }

        setCounts(current =>
          current?.todo === next.todo && current?.doing === next.doing
            ? current
            : next
        );
      } catch (error) {
        if (active && request === revision) {
          console.error("Error al consultar contadores:", error);
          setCounts(readTaskCounts(ownerId, boardId));
        }
      }
    }

    function scheduleLoad() {
      clearTimeout(debounce);
      debounce = setTimeout(() => void loadCounts(), 180);
    }

    function onVisibility() {
      if (document.visibilityState === "visible") scheduleLoad();
    }

    const channel = supabase
      .channel(`project-counts:${boardId}:${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "workspace_tasks",
          filter: `owner_id=eq.${ownerId}`
        },
        payload => {
          // Las eliminaciones pueden no incluir board_id.
          // En ese caso refrescar por seguridad.
          if (
            payload.eventType === "DELETE" ||
            payload.new?.board_id === boardId ||
            payload.old?.board_id === boardId
          ) {
            scheduleLoad();
          }
        }
      )
      .subscribe(status => {
        if (status === "SUBSCRIBED") {
          if (subscribedOnce) scheduleLoad();
          subscribedOnce = true;
        }
      });

    void loadCounts();
    window.addEventListener("focus", scheduleLoad);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearTimeout(debounce);
      window.removeEventListener("focus", scheduleLoad);
      document.removeEventListener("visibilitychange", onVisibility);
      void supabase.removeChannel(channel);
    };
  }, [boardId, ownerId, sharedProjectId]);

  return (
    <div className="ps-task-counts" role="group" aria-label="Tareas del tablero">
      <span
        className="ps-task-count ps-task-count-todo"
        data-label="Por hacer"
        title={counts ? `${counts.todo} tareas por hacer` : "Conteo no disponible"}
        aria-label={counts ? `${counts.todo} tareas por hacer` : "Por hacer: conteo no disponible"}
      >
        <span className="ps-task-count-dot" aria-hidden="true" />
        {counts ? counts.todo : "\u2014"}
      </span>
      <span
        className="ps-task-count ps-task-count-doing"
        data-label="En proceso"
        title={counts ? `${counts.doing} tareas en proceso` : "Conteo no disponible"}
        aria-label={counts ? `${counts.doing} tareas en proceso` : "En proceso: conteo no disponible"}
      >
        <span className="ps-task-count-dot" aria-hidden="true" />
        {counts ? counts.doing : "\u2014"}
      </span>
    </div>
  );
}

const OPTIONS = [
  {
    type: "kanban",
    title: "Kanban",
    description: "Tableros para organizar tus tareas",
    icon: ""
  },
  {
    type: "note",
    title: "Bloc de notas",
    description: "Documentos de texto libre",
    icon: ""
  },
  {
    type: "pizarra",
    title: "Pizarra",
    description: "Diagramas y dibujo digital",
    icon: ""
  }
];

export default function ProjectServices({ project, user, onOpenBoard, onOpenNote, onOpenPizarra }) {
  const shared = Boolean(project.sharedRole);

  const canManage = !shared || (
    project.sharedRole === "edit" &&
    project.sharedScope === "all"
  );
  const [viewMode, setViewMode] = useViewMode(
    user.id,
    "project:" + project.id
  );
  /* PROJECT SERVICES CACHE V2 */

  const [boards, setBoards] = useState(() =>
    ((shared ? null : getCachedProjectServices(user.id, project.id)) || [])
      .filter(item => item.kind === "kanban")
      .map(({ kind, ...item }) => item)
  );

  const [notes, setNotes] = useState(() =>
    ((shared ? null : getCachedProjectServices(user.id, project.id)) || [])
      .filter(item => item.kind === "note")
      .map(({ kind, ...item }) => item)
  );

  const [loading, setLoading] = useState(
    () => (shared ? null : getCachedProjectServices(user.id, project.id)) === null
  );
  const [pizarras, setPizarras] = useState([]);

  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);
  const [type, setType] = useState("kanban");
  const [title, setTitle] = useState("");
  const [editingNote, setEditingNote] = useState(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [content, setContent] = useState("");

  async function refresh() {
    const projectId = project.id;

    if (shared) {
      try {
        const result = await projectWorkspaceAction(
          projectId, "project"
        );

        setBoards(result.boards || []);
        setNotes(result.notes || []);

      } catch {
        setBoards([]);
        setNotes([]);
      } finally {
        setLoading(false);
      }

      return;
    }

    const [boardsResult, notesResult, pizarrasResult] = await Promise.all([
      supabase.from("workspace_boards")
        .select("*").eq("project_id", projectId)
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false }),
      supabase.from("workspace_notes")
        .select("id,title,created_at,updated_at,project_id,owner_id")
        .eq("project_id", projectId)
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false }),

      listarPizarras(user.id, projectId)
        .then(data => ({ data, error: null }))
        .catch(error => ({ data: null, error }))
    ]);

    if (pizarrasResult.error) {
      notifyWorkspace("error", pizarrasResult.error.message);
    } else {
      setPizarras(pizarrasResult.data || []);
    }

    if (boardsResult.error || notesResult.error) {
      notifyWorkspace(
        "error",
        boardsResult.error?.message ||
        notesResult.error?.message ||
        "No se pudo cargar el proyecto."
      );

      setLoading(false);
      return;
    }

    const nextBoards = boardsResult.data || [];
    const nextNotes = notesResult.data || [];

    // Guardar ambas listas en una cache independiente
    // para el proyecto actual.
    const cachedServices = [
      ...nextBoards.map(item => ({ ...item, kind: "kanban" })),
      ...nextNotes.map(item => ({ ...item, kind: "note" }))
    ];

    saveCachedProjectServices(user.id, projectId, cachedServices);

    setBoards(nextBoards);
    setNotes(nextNotes);
    setLoading(false);
  }

  useEffect(() => {
    const cached = (shared ? null : getCachedProjectServices(user.id, project.id));

    setEditingNote(null);
    setPizarras([]);

    if (cached !== null) {
      // Mostrar las tarjetas conocidas inmediatamente.
      setBoards(
        cached
          .filter(item => item.kind === "kanban")
          .map(({ kind, ...item }) => item)
      );

      setNotes(
        cached
          .filter(item => item.kind === "note")
          .map(({ kind, ...item }) => item)
      );

      setLoading(false);
    } else {
      setBoards([]);
      setNotes([]);
      setLoading(true);
    }

    // Actualizacion posterior desde Supabase.
    void refresh();
  }, [project.id, user.id]);

  useEffect(() => {
    if (!shared) return;

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    }, 5000);

    return () => clearInterval(timer);
  }, [project.id, user.id, shared]);

  function createModal() {
    if (!canManage) return;
    setType("kanban");
    setTitle("");
    setModal({ action: "create" });
  }

  function renameModal(item) {
    if (!canManage) return;
    setTitle(item.title);
    setType(item.kind);
    setModal({ action: "rename", item });
  }

  function deleteModal(item) {
    if (!canManage) return;
    setModal({ action: "delete", item });
  }

  async function openNote(note) {
    const { data, error } = await supabase
      .from("workspace_notes")
      .select("id,title,content")
      .eq("id", note.id)
      .eq("owner_id", user.id)
      .single();

    if (error) {
      notifyWorkspace("error", error.message);
      return;
    }

    setEditingNote(data);
    setNoteTitle(data.title);
    setContent(data.content || "");
  }

  async function saveService(event) {
    event.preventDefault();

    const name = title.trim();
    if (!name || busy || !canManage) return;

    if (shared) {
      setBusy(true);

      try {
        const editing = modal?.action === "rename";

        await projectWorkspaceAction(
          project.id,
          editing ? modal.item.kind : type,
          editing ? "rename_service" : "create_service",
          editing ? modal.item.id : null,
          { title: name }
        );

        setModal(null);

        await refresh();

        notifyWorkspace("success",
          editing ? "Nombre actualizado." : "Servicio creado."
        );

      } catch (error) {
        notifyWorkspace("error", error.message);
      } finally {
        setBusy(false);
      }

      return;
    }
    if (!user?.id || !project?.id || project.owner_id !== user.id) {
      notifyWorkspace("error", "El proyecto seleccionado no pertenece a esta cuenta. Regresa a Proyectos y vuelve a abrirlo.");
      return;
    }

    setBusy(true);
    const editing = modal?.action === "rename";
    const kind = editing ? modal.item.kind : type;

    if (kind === "pizarra") {

      try {

        if (editing) {

          await renombrarPizarra(
            user.id,
            modal.item.id,
            name,
            modal.item.version
          );

        } else {

          if (pizarras.length >= 10) {
            throw new Error(
              "El proyecto admite hasta 10 pizarras."
            );
          }

          await crearPizarra(
            user.id,
            name,
            project.id
          );
        }

        setModal(null);
        await refresh();

        notifyWorkspace(
          "success",
          editing
            ? "Nombre actualizado."
            : "Pizarra creada."
        );

      } catch (error) {

        notifyWorkspace("error", error.message);

      } finally {

        setBusy(false);
      }

      return;
    }

    const table = kind === "kanban"
      ? "workspace_boards"
      : "workspace_notes";

    let result;

    if (editing) {
      result = await supabase.from(table)
        .update({ title: name })
        .eq("id", modal.item.id)
        .eq("owner_id", user.id);
    } else {
      // La FK compuesta requiere un proyecto existente con este mismo owner_id.
      // Validar antes de insertar evita intentar crear servicios sobre proyectos
      // ajenos, eliminados o restaurados desde una sesion anterior.
      const { data: parentProject, error: parentError } = await supabase
        .from("workspace_projects")
        .select("id")
        .eq("id", project.id)
        .eq("owner_id", user.id)
        .maybeSingle();

      if (parentError || !parentProject) {
        setBusy(false);
        if (parentError) console.error("No se pudo verificar el proyecto:", parentError);
        notifyWorkspace(
          "error",
          parentError
            ? "No se pudo verificar el proyecto. Revisa la conexion y tus permisos."
            : "El proyecto no existe para esta cuenta. Vuelve a Proyectos y abre uno de tu usuario."
        );
        return;
      }

      result = await supabase.from(table).insert({
        title: name,
        project_id: parentProject.id,
        owner_id: user.id,
        ...(kind === "note" ? { content: "" } : {})
      });
    }

    setBusy(false);

    if (result.error) {
      console.error("No se pudo guardar el servicio:", result.error);
      notifyWorkspace(
        "error",
        result.error.code === "23503"
          ? "No se pudo asociar el servicio al proyecto. Comprueba que sea tuyo y vuelve a abrirlo."
          : result.error.message
      );
      return;
    }

    setModal(null);
    notifyWorkspace(
      "success",
      editing ? "Nombre actualizado." : "Servicio creado."
    );
    await refresh();
  }

  async function removeService() {
    if (!modal?.item || busy || !canManage) return;

    if (shared) {
      setBusy(true);

      try {
        await projectWorkspaceAction(
          project.id,
          modal.item.kind,
          "delete_service",
          modal.item.id
        );

        setModal(null);
        await refresh();

        notifyWorkspace("success", "Servicio eliminado.");

      } catch (error) {
        notifyWorkspace("error", error.message);
      } finally {
        setBusy(false);
      }

      return;
    }

    setBusy(true);
    const item = modal.item;

    if (item.kind === "pizarra") {

      try {

        await eliminarPizarra(
          user.id,
          item.id,
          item.version
        );

        setModal(null);
        await refresh();

        notifyWorkspace("success", "Pizarra eliminada.");

      } catch (error) {

        notifyWorkspace("error", error.message);

      } finally {

        setBusy(false);
      }

      return;
    }

    const table = item.kind === "kanban"
      ? "workspace_boards"
      : "workspace_notes";

    const { error } = await supabase.from(table)
      .delete()
      .eq("id", item.id)
      .eq("owner_id", user.id);

    setBusy(false);

    if (error) {
      notifyWorkspace("error", error.message);
      return;
    }

    setModal(null);
    notifyWorkspace("success", "Servicio eliminado.");
    await refresh();
  }

  async function saveNote(event) {
    event.preventDefault();
    if (!editingNote || !noteTitle.trim() || busy) return;

    setBusy(true);

    const { error } = await supabase.from("workspace_notes")
      .update({
        title: noteTitle.trim(),
        content,
        updated_at: new Date().toISOString()
      })
      .eq("id", editingNote.id)
      .eq("owner_id", user.id);

    setBusy(false);

    if (error) {
      notifyWorkspace("error", error.message);
      return;
    }

    notifyWorkspace("success", "Nota guardada correctamente.");
    setEditingNote(null);
    await refresh();
  }

  const services = [
    ...boards.map(item => ({ ...item, kind: "kanban" })),
    ...notes.map(item => ({ ...item, kind: "note" })),

    ...(!shared ? pizarras.map(item => ({
      ...item,
      title: item.titulo,
      kind: "pizarra"
    })) : [])
  ].sort((a, b) => {
    const first = new Date(a.created_at).getTime();
    const second = new Date(b.created_at).getTime();
    return first - second;
  });

  return (
    <section className={"ps-root" + (!canManage ? " wps-no-manage" : "")}>
      <div className="ps-heading wvm-heading">
        <div>
          <span className="ps-eyebrow">ESPACIO DE PROYECTO</span>
          <h1>{project.title}</h1>
          <p>Organiza las herramientas que necesita este proyecto.</p>
        </div>
        <div className="wvm-heading-actions">
          {project.owner_id === user.id && (
            <ProjectShareButton project={project}/>
          )}
          <ViewModeSelector value={viewMode} onChange={setViewMode}/>
          <button type="button" className="ps-add" onClick={createModal}>
            <Plus size={17}/> Añadir servicio
          </button>
        </div>
      </div>

      {loading ? (
        <div className="ps-empty"><div className={"ps-loading-grid" + (viewMode === "list" ? " wvm-loading-list" : "")} aria-label="Cargando servicios">
  {[1, 2, 3].map(item => (
    <div className="ps-loading-card" key={item} aria-hidden="true">
      <span className="ps-loading-icon ps-shimmer" />
      <span className="ps-loading-line ps-loading-long ps-shimmer" />
      <span className="ps-loading-line ps-loading-medium ps-shimmer" />
      <span className="ps-loading-line ps-loading-short ps-shimmer" />
    </div>
  ))}
</div></div>
      ) : services.length === 0 ? (
        <div className="ps-empty">
          <div className="ps-empty-symbol">＋</div>
          <h2>Tu proyecto está listo</h2>
          <p>{shared
            ? "Agrega un Kanban o un Bloc de notas para comenzar."
            : "Agrega un Kanban, Bloc de notas o Pizarra para comenzar."
          }</p>
          <button type="button" className="ps-add" onClick={createModal}>
            Añadir primer servicio
          </button>
        </div>
      ) : (
        <div className={"ps-grid" + (viewMode === "list" ? " wvm-service-list" : "")}>
          {viewMode === "list" && (
            <div className="ps-service-list-head" aria-hidden="true">
              <span>Servicio</span>

              <div className="ps-list-status-head">
                <span>Por hacer</span>
                <span>En proceso</span>
              </div>

              <span className="ps-list-actions-head">
                Acciones
              </span>
            </div>
          )}

          {services.map(item => (
            <article
              className={`ps-card ps-card-${item.kind}`}
              key={`${item.kind}-${item.id}`}
            >
              <button
                type="button"
                className="ps-card-open"
                onClick={() =>
                  item.kind === "kanban"
                    ? onOpenBoard(item)
                    : item.kind === "pizarra"
                      ? onOpenPizarra?.(item)
                      : onOpenNote(item)
                }
                aria-label={`Abrir ${item.title}`}
              >
                <div className="ps-card-head">
  <div className="ps-card-copy">
    <strong>{item.title}</strong>
    <small>
      {item.kind === "kanban"
        ? "Kanban"
        : item.kind === "pizarra"
          ? "Pizarra"
          : "Bloc de notas"}
    </small>
  </div>

  <span className="ps-card-icon">
    {item.kind === "kanban" ? (
      <Columns3
        size={23}
        strokeWidth={2}
        aria-hidden="true"
      />
    ) : item.kind === "pizarra" ? (
      <PenTool size={23} strokeWidth={2} aria-hidden="true"/>
    ) : (
      <NotebookPen
        size={23}
        strokeWidth={2}
        aria-hidden="true"
      />
    )}
  </span>
</div>


              </button>

              {item.kind === "kanban" ? (
                <ProjectTaskCounters
    boardId={item.id}
    ownerId={user.id}
    sharedProjectId={shared ? project.id : null}
  />
              ) : viewMode === "list" ? (
                <div className="ps-list-not-applicable"
                  aria-label="No aplica a blocs de notas">
                  <span aria-hidden="true">—</span>
                  <span aria-hidden="true">—</span>
                </div>
              ) : null}

              <div className="ps-card-actions">
  {/* PROJECT SERVICES ICON FIX V1 */}
  <button
    type="button"
    className="ps-icon-button ps-edit-button"
    title="Cambiar nombre"
    aria-label={`Editar ${item.title}`}
    onClick={(event) => {
      event.stopPropagation();
      renameModal(item);
    }}
  >
    <Pencil size={17} strokeWidth={2} aria-hidden="true" />
  </button>

  <button
    type="button"
    className="ps-icon-button ps-delete-button"
    title="Eliminar servicio"
    aria-label={`Eliminar ${item.title}`}
    onClick={(event) => {
      event.stopPropagation();
      deleteModal(item);
    }}
  >
    <Trash2 size={17} strokeWidth={2} aria-hidden="true" />
  </button>
</div>
            </article>
          ))}
          {viewMode !== "list" && (
          <button
            type="button"
            className="ps-card ps-new-card"
            onClick={createModal}
          >
            <span className="ps-new-icon"><Plus size={25} strokeWidth={2.2} /></span>
            <strong>Nuevo servicio</strong>
            <small>{shared
              ? "Kanban o Bloc de notas"
              : "Kanban, Bloc de notas o Pizarra"
            }</small>
          </button>
          )}
        </div>
      )}

      {editingNote && (
        <div className="ps-overlay" role="presentation">
          <section
            className="ps-dialog ps-editor"
            role="dialog"
            aria-modal="true"
            aria-label="Editor de notas"
          >
            <form onSubmit={saveNote}>
              <div className="ps-dialog-head">
                <div>
                  <span className="ps-eyebrow">BLOC DE NOTAS</span>
                  <h2>Editar nota</h2>
                </div>
                <button
                  type="button"
                  className="ps-close"
                  onClick={() => setEditingNote(null)}
                  aria-label="Cerrar editor"
                ><WorkspaceCloseIcon size={18} strokeWidth={2} aria-hidden="true"/></button>
              </div>

              <label htmlFor="ps-note-title">Título</label>
              <input
                id="ps-note-title"
                value={noteTitle}
                onChange={e => setNoteTitle(e.target.value)}
                maxLength={150}
                required
              />

              <label htmlFor="ps-note-content">Contenido</label>
              <textarea
                id="ps-note-content"
                value={content}
                onChange={e => setContent(e.target.value)}
                placeholder="Escribe tus ideas libremente..."
                rows={12}
              />

              <div className="ps-dialog-footer">
                <button type="button" onClick={() => setEditingNote(null)}>
                  Cancelar
                </button>
                <button className="ps-add" type="submit" disabled={busy}>
                  {busy ? "Guardando..." : "Guardar nota"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {modal && (
        <div className="ps-overlay" role="presentation">
          <section
            className="ps-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Administrar servicio"
          >
            {modal.action === "delete" ? (
              <>
                <div className="ps-dialog-head">
                  <div>
                    <span className="ps-eyebrow">CONFIRMACIÓN</span>
                    <h2>¿Eliminar servicio?</h2>
                  </div>
                  <button aria-label="Cerrar" type="button" className="ps-close" onClick={() => setModal(null)}><WorkspaceCloseIcon size={18} strokeWidth={2} aria-hidden="true"/></button>
                </div>
                <p>
                  Se eliminará {modal.item.title} y su contenido.
                  Esta operación no se puede deshacer.
                </p>
                <div className="ps-dialog-footer">
                  <button onClick={() => setModal(null)}>Cancelar</button>
                  <button
                    className="ps-danger"
                    disabled={busy}
                    onClick={removeService}
                  >
                    {busy ? "Eliminando..." : "Eliminar"}
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={saveService}>
                <div className="ps-dialog-head">
                  <div>
                    <span className="ps-eyebrow">SERVICIOS</span>
                    <h2>
                      {modal.action === "rename"
                        ? "Editar nombre"
                        : "Añadir servicio"}
                    </h2>
                  </div>
                  <button aria-label="Cerrar"
                    type="button"
                    className="ps-close"
                    onClick={() => setModal(null)}
                  ><WorkspaceCloseIcon size={18} strokeWidth={2} aria-hidden="true"/></button>
                </div>

                {modal.action === "create" && (
                  <div className="ps-options">
                    {OPTIONS.filter(option =>
                      !shared || option.type !== "pizarra"
                    ).map(option => (
                      <button
                        key={option.type}
                        type="button"
                        className={type === option.type ? "selected" : ""}
                        onClick={() => setType(option.type)}
                      >
                        <span className={`ps-option-icon ps-option-${option.type}`}>
                          {option.type === "kanban" ? (
                            <Columns3 size={23} strokeWidth={2} />
                          ) : option.type === "pizarra" ? (
                            <PenTool size={23} strokeWidth={2}/>
                          ) : (
                            <NotebookPen size={23} strokeWidth={2} />
                          )}
                        </span>
                        <strong>{option.title}</strong>
                        <small>{option.description}</small>
                      </button>
                    ))}
                  </div>
                )}

                <label htmlFor="ps-service-title">
                  Nombre del servicio
                </label>
                <input
                  id="ps-service-title"
                  placeholder={
                    type === "kanban"
                      ? "Ej. Planificación del proyecto"
                      : type === "pizarra"
                        ? "Ej. Arquitectura del sistema"
                        : "Ej. Ideas y apuntes"
                  }
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  maxLength={150}
                  autoFocus
                  required
                />

                <div className="ps-dialog-footer">
                  <button type="button" onClick={() => setModal(null)}>
                    Cancelar
                  </button>
                  <button type="submit" className="ps-add" disabled={busy}>
                    {busy ? "Guardando..." :
                      modal.action === "rename"
                        ? "Guardar cambios"
                        : "Crear servicio"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
