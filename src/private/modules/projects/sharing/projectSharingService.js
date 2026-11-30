import { supabase } from "../../../shared/services/client";

async function rpc(name, params = {}) {
  const { data, error } = await supabase.rpc(name, params);

  if (error) throw error;

  return data;
}

export const getProjectSharing = projectId =>
  rpc("get_project_sharing", {
    p_project_id: projectId
  });

export const saveProjectSharing = ({
  projectId,
  memberId,
  role,
  scope,
  boards,
  notes
}) => rpc("save_project_sharing", {
  p_project_id: projectId,
  p_member_id: memberId,
  p_role: role,
  p_scope: scope,
  p_board_ids: boards,
  p_note_ids: notes
});

export const revokeProjectSharing = (projectId, memberId) =>
  rpc("revoke_project_sharing", {
    p_project_id: projectId,
    p_member_id: memberId
  });

export const listReceivedProjects = () =>
  rpc("list_received_projects");

export const getReceivedProject = (
  projectId,
  kind = null,
  resourceId = null
) => rpc("get_received_project", {
  p_project_id: projectId,
  p_kind: kind,
  p_resource_id: resourceId
});

export const mutateReceivedTask = (projectId, boardId, action, taskId, data = {}) =>
  rpc("mutate_received_task", {
    p_project_id: projectId,
    p_board_id: boardId,
    p_action: action,
    p_task_id: taskId,
    p_data: data
  });


export const saveProjectSharingBatch = (projectId, changes) =>
  rpc("save_project_sharing_batch", {
    p_project_id: projectId,
    p_changes: changes
  });
