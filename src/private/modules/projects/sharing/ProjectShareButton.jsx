import React, {
  useEffect,
  useRef,
  useState
} from "react";

import { createPortal } from "react-dom";

import {
  Share2,
  X,
  Folder,
  Search,
  UserRound,
  Plus,
  Trash2,
  ChevronDown,
  Columns3,
  NotebookPen,
  Undo2
} from "lucide-react";

import {
  getProjectSharing,
  saveProjectSharingBatch
} from "./projectSharingService.js";

import {
  notifyWorkspace
} from "../../../shared/notifications/WorkspaceToasts.jsx";

import "./ProjectSharing.css";

function toDraft(member) {
  return {
    memberId: member.member_id,
    role: member.role,
    scope: member.scope,
    removed: false,

    resources: (member.resources || []).map(item =>
      item.board_id
        ? "kanban:" + item.board_id
        : "note:" + item.note_id
    )
  };
}

function normalizeAccess(item) {
  return JSON.stringify({
    role: item.role,
    scope: item.scope,
    resources: item.scope === "all"
      ? []
      : [...new Set(item.resources)].sort()
  });
}

function ShareDialog({ project, onClose }) {
  const dialog = useRef(null);
  const searchArea = useRef(null);

  const [data, setData] = useState(null);
  const [draft, setDraft] = useState([]);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    if (!searchOpen) return;

    function closeOutside(event) {
      if (!searchArea.current?.contains(event.target)) {
        setSearchOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);

    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [searchOpen]);

  const [expanded, setExpanded] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const accent =
    project.appearance?.folderColor ||
    project.appearance?.iconColor ||
    project.appearance?.color ||
    "#0a84ff";

  useEffect(() => {
    if (dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    }
  }, []);

  useEffect(() => {
    let active = true;

    getProjectSharing(project.id)
      .then(config => {
        if (!active) return;

        setData(config);

        setDraft(
          (config.members || [])
            .filter(item =>
              item.member_id !== project.owner_id
            )
            .map(toDraft)
        );
      })
      .catch(err => {
        if (active) {
          setError(
            err.message || "No se pudieron cargar los accesos."
          );
        }
      });

    return () => {
      active = false;
    };
  }, [project.id, project.owner_id]);

  const original = (data?.members || [])
    .filter(item => item.member_id !== project.owner_id)
    .map(toDraft);

  const users = (data?.users || [])
    .filter(person => person.id !== project.owner_id);

  const availableUsers = users.filter(person =>
    !draft.some(item => item.memberId === person.id) &&
    (person.email || "")
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  const resources = [
    ...(data?.boards || []).map(item => ({
      ...item,
      kind: "kanban",
      key: "kanban:" + item.id
    })),

    ...(data?.notes || []).map(item => ({
      ...item,
      kind: "note",
      key: "note:" + item.id
    }))
  ];

  const resourceKeys = new Set(
    resources.map(item => item.key)
  );

  const activeMembers = draft.filter(item => !item.removed);

  function patchMember(memberId, patch) {
    setDraft(current =>
      current.map(item =>
        item.memberId === memberId
          ? { ...item, ...patch }
          : item
      )
    );

    setError("");
  }

  function addMember(person) {
    if (
      busy ||
      !person ||
      person.id === project.owner_id
    ) return;

    setDraft(current => {
      if (current.some(item =>
        item.memberId === person.id
      )) {
        return current;
      }

      return [
        ...current,
        {
          memberId: person.id,
          role: "read",
          scope: "all",
          resources: [],
          removed: false
        }
      ];
    });

    setSearch("");
    setSearchOpen(false);
    setExpanded(null);
    setError("");
  }

  function removeMember(memberId) {
    if (busy) return;

    const existed = original.some(item =>
      item.memberId === memberId
    );

    setDraft(current =>
      existed
        ? current.map(item =>
            item.memberId === memberId
              ? { ...item, removed: true }
              : item
          )
        : current.filter(item =>
            item.memberId !== memberId
          )
    );

    if (expanded === memberId) {
      setExpanded(null);
    }

    setError("");
  }

  function toggleResource(memberId, key) {
    setDraft(current =>
      current.map(item => {
        if (item.memberId !== memberId) {
          return item;
        }

        return {
          ...item,
          resources: item.resources.includes(key)
            ? item.resources.filter(value => value !== key)
            : [...item.resources, key]
        };
      })
    );

    setError("");
  }

  const pending = [];

  for (const item of draft) {
    const previous = original.find(value =>
      value.memberId === item.memberId
    );

    if (item.removed) {
      if (previous) {
        pending.push({
          action: "revoke",
          member_id: item.memberId
        });
      }

      continue;
    }

    if (
      !previous ||
      normalizeAccess(previous) !== normalizeAccess(item)
    ) {
      pending.push({
        action: "save",
        member_id: item.memberId,
        role: item.role,
        scope: item.scope,

        boards: item.scope === "selected"
          ? item.resources
              .filter(key =>
                resourceKeys.has(key) &&
                key.startsWith("kanban:")
              )
              .map(key => key.slice(7))
          : [],

        notes: item.scope === "selected"
          ? item.resources
              .filter(key =>
                resourceKeys.has(key) &&
                key.startsWith("note:")
              )
              .map(key => key.slice(5))
          : []
      });
    }
  }

  const invalid = pending.some(item =>
    item.action === "save" &&
    item.scope === "selected" &&
    !item.boards.length &&
    !item.notes.length
  );

  async function save() {
    if (busy || !pending.length || invalid) return;

    setBusy(true);
    setError("");
    setSearchOpen(false);

    try {
      const result = await saveProjectSharingBatch(
        project.id,
        pending
      );

      if (result?.status !== "saved") {
        throw new Error(
          "No se pudieron guardar los cambios."
        );
      }

      window.dispatchEvent(
        new Event("workspace-project-sharing-changed")
      );

      dialog.current?.close();
      onClose();

      notifyWorkspace(
        "success",
        "Permisos del proyecto actualizados."
      );

    } catch (err) {
      setError(
        err.message || "No se pudieron guardar los cambios."
      );

    } finally {
      setBusy(false);
    }
  }


  return createPortal(
    <dialog
      ref={dialog}
      className="wps-dialog wps-share-dialog wps-compact-v3 wps-fixed-v4"
      aria-labelledby="wps-dialog-title"
      onCancel={event => {
        event.preventDefault();

        if (searchOpen) {
          setSearchOpen(false);
          return;
        }

        if (!busy) onClose();
      }}
    >
      <div className="wps-compact-shell">

        {/* ENCABEZADO FIJO */}

        <header className="wps-dialog-header">
          <h2 id="wps-dialog-title">Compartir proyecto</h2>

          <button
            type="button"
            className="wps-close"
            disabled={busy}
            aria-label="Cerrar"
            onClick={onClose}
          >
            <X size={18}/>
          </button>
        </header>

        <div className="wps-compact-project">
          <Folder size={18} style={{ color: accent }}/>
          <strong>{project.title}</strong>
        </div>

        {data && (
          <div className="wps-search-area" ref={searchArea}>
            <div className="wps-search-input">
              <Search size={17}/>

              <input
                type="search"
                placeholder="Buscar usuario por correo..."
                aria-label="Buscar usuario"
                disabled={busy}
                value={search}
                onFocus={() => setSearchOpen(true)}
                onClick={() => setSearchOpen(true)}
                onChange={event => {
                  setSearch(event.target.value);
                  setSearchOpen(true);
                }}
              />

              {searchOpen && (
                <button
                  type="button"
                  className="wps-search-close"
                  aria-label="Cerrar resultados"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearch("");
                  }}
                >
                  <X size={15}/>
                </button>
              )}
            </div>

          {searchOpen && (
            <div className="wps-search-results">
              {availableUsers.length ? (
                availableUsers.map(person => (
                  <button
                    type="button"
                    key={person.id}
                    className="wps-search-result"
                    disabled={busy}
                    onClick={() => addMember(person)}
                  >
                    <UserRound size={17}/>
                    <span>{person.email}</span>
                    <Plus size={16}/>
                  </button>
                ))
              ) : (
                <p className="wps-muted">
                  No hay usuarios disponibles.
                </p>
              )}
            </div>
          )}

          </div>
        )}

        {/* AREA DESPLAZABLE */}

        <div className="wps-v4-body">

          {!data && !error && (
            <p className="wps-muted">
              Cargando usuarios...
            </p>
          )}

          {data && (
            <>
              <div className="wps-compact-heading">
                <strong>Personas con acceso</strong>
                <small>{activeMembers.length}</small>
              </div>

              <div className="wps-compact-members">
                {!draft.length && (
                  <p className="wps-v4-empty">
                    No hay colaboradores.
                  </p>
                )}

                {draft.map(item => {
                  const person = users.find(
                    user => user.id === item.memberId
                  );

                  const previous = original.find(
                    value => value.memberId === item.memberId
                  );

                  const email =
                    person?.email || "Usuario no disponible";

                  const resourceCount =
                    item.resources.filter(
                      key => resourceKeys.has(key)
                    ).length;

                  const isExpanded =
                    expanded === item.memberId;

                  return (
                    <div
                      className="wps-compact-member"
                      key={item.memberId}
                    >
                      <div className="wps-v4-member-row">

                        <span className="wps-compact-avatar">
                          <UserRound size={16}/>
                        </span>

                        <div className="wps-v4-person">

                          <div className="wps-v4-name">
                            <strong title={email}>
                              {email}
                            </strong>

                            {!previous && !item.removed && (
                              <small className="wps-v4-new">
                                Nuevo
                              </small>
                            )}
                          </div>

                          {item.removed ? (
                            <small className="wps-pending-remove">
                              Se quitará el acceso
                            </small>
                          ) : (
                            <div className="wps-v4-controls">

                              {/* ALCANCE VISIBLE */}

                              <select
                                aria-label={"Contenido de " + email}
                                value={item.scope}
                                disabled={busy || !person}
                                onChange={event => {
                                  const scope = event.target.value;

                                  patchMember(item.memberId, {
                                    scope
                                  });

                                  setExpanded(
                                    scope === "selected"
                                      ? item.memberId
                                      : null
                                  );
                                }}
                              >
                                <option value="all">
                                  Proyecto completo
                                </option>

                                <option value="selected">
                                  Contenido específico
                                </option>
                              </select>

                              {/* PERMISO */}

                              <select
                                aria-label={"Permiso de " + email}
                                value={item.role}
                                disabled={busy || !person}
                                onChange={event =>
                                  patchMember(item.memberId, {
                                    role: event.target.value
                                  })
                                }
                              >
                                <option value="read">
                                  Lector
                                </option>

                                <option value="edit">
                                  Editor
                                </option>
                              </select>

                            </div>
                          )}

                          {!item.removed &&
                            item.scope === "selected" && (
                              <button
                                type="button"
                                className="wps-v4-resource-trigger"
                                aria-expanded={isExpanded}
                                disabled={busy || !person}
                                onClick={() =>
                                  setExpanded(
                                    isExpanded
                                      ? null
                                      : item.memberId
                                  )
                                }
                              >
                                <span>
                                  {isExpanded
                                    ? "Ocultar contenido"
                                    : "Elegir contenido"}

                                  {" (" + resourceCount + ")"}
                                </span>

                                <ChevronDown size={13}/>
                              </button>
                            )}

                        </div>

                        {item.removed ? (
                          <button
                            type="button"
                            className="wps-compact-undo"
                            disabled={busy}
                            title="Deshacer"
                            aria-label="Deshacer"
                            onClick={() =>
                              patchMember(item.memberId, {
                                removed: false
                              })
                            }
                          >
                            <Undo2 size={16}/>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="wps-compact-delete"
                            title="Quitar acceso"
                            aria-label={"Quitar acceso de " + email}
                            disabled={busy}
                            onClick={() =>
                              removeMember(item.memberId)
                            }
                          >
                            <Trash2 size={16}/>
                          </button>
                        )}

                      </div>

                      {/* MODULOS DEL PROYECTO */}

                      {!item.removed &&
                        item.scope === "selected" &&
                        isExpanded && (
                          <div className="wps-v4-resources">

                            {!resources.length && (
                              <p className="wps-muted">
                                No hay servicios disponibles.
                              </p>
                            )}

                            {resources.map(resource => {
                              const isBoard =
                                resource.kind === "kanban";

                              const Icon = isBoard
                                ? Columns3
                                : NotebookPen;

                              return (
                                <label key={resource.key}>
                                  <input
                                    type="checkbox"
                                    disabled={busy || !person}
                                    checked={item.resources.includes(
                                      resource.key
                                    )}
                                    onChange={() =>
                                      toggleResource(
                                        item.memberId,
                                        resource.key
                                      )
                                    }
                                  />

                                  <Icon
                                    size={17}
                                    style={{
                                      color: isBoard
                                        ? "#00bfa5"
                                        : "#a855f7"
                                    }}
                                  />

                                  <span>
                                    <strong>
                                      {resource.title}
                                    </strong>

                                    <small>
                                      {isBoard
                                        ? "Kanban"
                                        : "Bloc de notas"}
                                    </small>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}

                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* BOTONES FIJOS */}

        <div className="wps-v4-footer">

          {invalid && (
            <p className="wps-error">
              Selecciona al menos un servicio.
            </p>
          )}

          {error && (
            <p className="wps-error" role="alert">
              {error}
            </p>
          )}

          <div className="wps-v4-actions">

            <button
              type="button"
              className="wps-compact-cancel"
              disabled={busy}
              onClick={onClose}
            >
              Cancelar
            </button>

            <button
              type="button"
              className="wps-primary"
              disabled={
                !data ||
                busy ||
                invalid ||
                !pending.length
              }
              onClick={save}
            >
              {busy
                ? "Guardando..."
                : "Guardar cambios"}
            </button>

          </div>
        </div>

      </div>
    </dialog>,
    document.body
  );
}

export default function ProjectShareButton({ project }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="wps-share-button"
        onClick={() => setOpen(true)}
      >
        <Share2 size={17}/>
        Compartir
      </button>

      {open && (
        <ShareDialog
          key={project.id}
          project={project}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
