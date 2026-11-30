import { SharedSidebarSection } from "../../../layout/sidebar/projects/ProjectSidebarSection.jsx";
import React, { useEffect, useState } from "react";

import {
  Folder,
  Share2,
  Columns3,
  NotebookPen,
  ArrowLeft
} from "lucide-react";

import DOMPurify from "dompurify";

import ProjectServices from "../services/ProjectServices.jsx";
import WorkspaceBreadcrumbs from "../../../layout/WorkspaceBreadcrumbs.jsx";
import Icon from "../../../shared/components/WorkspaceIcon.jsx";
import { projectWorkspaceAction } from "./projectWorkspaceAccess.js";

const OriginalKanban = React.lazy(
  () => import("../kanban/KanbanBoard.jsx")
);

const OriginalNoteEditor = React.lazy(
  () => import("../../notes/NoteEditor.jsx")
);

import { normalizeSharedNoteContent }
  from "../../notes/NoteEditor.jsx";

import { supabase } from "../../../shared/services/client";

import {
  listReceivedProjects,
  getReceivedProject
} from "./projectSharingService.js";

import "./ProjectSharing.css";

export function useReceivedProjects(userId, authorized) {
  const [result, setResult] = useState({
    userId: null,
    items: []
  });

  useEffect(() => {
    if (!userId || !authorized) return;

    let active = true;
    let busy = false;

    async function refresh() {
      if (busy || !active) return;

      busy = true;

      try {
        const items = await listReceivedProjects();

        if (active) {
          setResult({ userId, items: items || [] });
        }
      } catch {
        if (active) {
          setResult({ userId, items: [] });
        }
      } finally {
        busy = false;
      }
    }

    void refresh();

    const timer = setInterval(refresh, 15000);

    window.addEventListener("focus", refresh);

    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, authorized]);

  return authorized && result.userId === userId
    ? result.items
    : [];
}

export function ReceivedProjectNavigation({
  items,
  selectedId,
  onOpen
}) {
  if (!items.length) return renderSharedSidebarSection(null);

  return renderSharedSidebarSection((
    <>
      <></>

      <div className="private-sidebar-projects">
        {items.map(item => (
          <button
            type="button"
            key={item.id}
            className={
              "private-sidebar-link private-project-link" +
              (selectedId === item.id ? " active-project" : "")
            }
            style={{
    "--folder-accent":
      item.appearance?.folderColor || "#0a84ff"
  }}
            title={item.title}
            onClick={() => onOpen(item)}
          >
            <Icon name="folder" size={17}/>
            <span>{item.title}</span>
          </button>
        ))}
      </div>
    </>
  ));
}

export function ReceivedProjectList({ items, onOpen }) {
  if (!items.length) return null;

  return (
    <section className="wps-received-list">
      <h2>Compartidos conmigo</h2>

      <div className="wps-resource-grid">
        {items.map(item => (
          <button
            type="button"
            className="wps-resource-card"
            key={item.id}
            onClick={() => onOpen(item)}
          >
            <Folder size={22}/>

            <span>
              <strong>{item.title}</strong>
              <small>Proyecto compartido</small>
            </span>

            <Share2 size={16}/>
          </button>
        ))}
      </div>
    </section>
  );
}



// La navegacion compartida utiliza las mismas vistas privadas.

export function ReceivedProjectView({
  user,
  userId,
  projectId,
  openHome,
  onBack
}) {
  const [result, setResult] = useState(null);
  const [selection, setSelection] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let running = false;

    async function refresh() {
      if (!active || running) return;

      running = true;

      try {
        const next = await projectWorkspaceAction(
          projectId, "project"
        );

        if (active) {
          setResult(next);
          setError("");
        }

      } catch (err) {
        if (active) {
          setResult(null);
          setError(
            err.message || "El proyecto ya no está disponible."
          );
        }
      } finally {
        running = false;
      }
    }

    void refresh();

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    }, 3000);

    window.addEventListener("focus", refresh);

    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, projectId]);

  if (error) {
    return (
      <p className="wps-error" role="alert">
        {error}
      </p>
    );
  }

  if (!result) {
    return <p>Cargando proyecto...</p>;
  }

  const project = {
    ...result.project,
    sharedRole: result.role,
    sharedScope: result.scope
  };

  const board = selection?.kind === "kanban"
    ? result.boards.find(item => item.id === selection.id)
    : null;

  const note = selection?.kind === "note"
    ? result.notes.find(item => item.id === selection.id)
    : null;

  const mode = board ? "board" : "project";

  const permissionKey =
    project.id + ":" +
    project.sharedRole + ":" +
    project.sharedScope;

  function openProject() {
    setSelection(null);
  }

  return (
    <>
      <WorkspaceBreadcrumbs
        view={mode}
        project={project}
        board={board || null}
        noteId={note?.id || null}
        openHome={openHome}
        openProjects={onBack}
        openProject={openProject}
      />

      <React.Suspense
        fallback={<p>Cargando herramienta...</p>}
      >
        {board ? (
          <OriginalKanban
            key={permissionKey + ":" + board.id}
            board={board}
            user={user}
            sharedProject={project}
          />
        ) : note ? (
          <OriginalNoteEditor
            key={permissionKey + ":" + note.id}
            noteId={note.id}
            sharedProject={project}
            onBack={openProject}
          />
        ) : (
          <ProjectServices
            key={permissionKey}
            project={project}
            user={user}
            onOpenBoard={item =>
              setSelection({
                kind: "kanban",
                id: item.id
              })
            }
            onOpenNote={item =>
              setSelection({
                kind: "note",
                id: item.id
              })
            }
          />
        )}
      </React.Suspense>
    </>
  );
}



function renderSharedSidebarSection(content) {
  return (
    <SharedSidebarSection>
      {content}
    </SharedSidebarSection>
  );
}

