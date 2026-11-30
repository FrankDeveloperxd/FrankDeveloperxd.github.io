import { supabase } from "../../../shared/services/client";

export async function projectWorkspaceAction(
  projectId,
  kind,
  action = "read",
  resourceId = null,
  data = {}
) {
  const result = await supabase.rpc(
    "project_workspace_action",
    {
      p_project_id: projectId,
      p_kind: kind,
      p_action: action,
      p_resource_id: resourceId,
      p_data: data
    }
  );

  if (result.error) throw result.error;

  return result.data;
}

// Adaptar las consultas del Kanban original.
// No modifica el cliente global de Supabase.

export function createProjectTaskClient(projectId, boardId) {
  return {
    from(table) {
      if (table !== "workspace_tasks") {
        throw new Error("Tabla no autorizada.");
      }

      let action = "read";
      let payload = {};
      let taskId = null;

      async function execute() {
        try {
          if (action === "read") {
            const board = await projectWorkspaceAction(
              projectId, "kanban", "read", boardId
            );

            return {
              data: board.tasks || [],
              error: null
            };
          }

          const data = await projectWorkspaceAction(
            projectId,
            "kanban",
            action,
            boardId,
            {
              ...payload,
              ...(taskId ? { id: taskId } : {})
            }
          );

          return { data, error: null };

        } catch (error) {
          return { data: null, error };
        }
      }

      const query = {
        select() {
          return query;
        },

        order() {
          return query;
        },

        eq(column, value) {
          if (column === "id") {
            taskId = value;

          } else if (
            column !== "board_id" ||
            value !== boardId
          ) {
            throw new Error("Filtro no autorizado.");
          }

          return query;
        },

        insert(values) {
          action = "create_task";

          payload = {
            title: values.title
          };

          return query;
        },

        update(values) {
          action = "update_task";
          payload = { ...values };

          return query;
        },

        delete() {
          action = "delete_task";
          return query;
        },

        single() {
          return query;
        },

        then(resolve, reject) {
          return execute().then(resolve, reject);
        }
      };

      return query;
    }
  };
}

export async function saveProjectNote(
  projectId,
  noteId,
  version,
  snapshot
) {
  try {
    const result = await projectWorkspaceAction(
      projectId,
      "note",
      "save_note",
      noteId,
      {
        version: String(version),
        title: snapshot.title,
        document: snapshot.document
      }
    );

    if (result?.status === "conflict") {
      return { data: null, error: null };
    }

    if (result?.status !== "saved") {
      throw new Error("No se pudo guardar.");
    }

    return {
      data: {
        share_edit_version: result.version
      },
      error: null
    };

  } catch (error) {
    return { data: null, error };
  }
}
