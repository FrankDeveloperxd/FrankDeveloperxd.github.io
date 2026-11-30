import { ProjectSidebarSection } from "./ProjectSidebarSection.jsx";
import { ReceivedProjectNavigation } from "../../../modules/projects/sharing/ReceivedProjects.jsx";
import "./ProjectNavigation.css";
import React from "react";
import Icon from "../../../shared/components/WorkspaceIcon.jsx";

export default function ProjectNavigation({
  receivedProjects = [], receivedProjectId, openReceivedProject,

  projects,
  projectCovers,
  project,
  openProject,
  openProjects,
  setSideOpen
}) {
  return (
    <>
      <ProjectSidebarSection title="MIS PROYECTOS">
<div className="private-sidebar-projects">
            {projects.map(item => (
              <button
                type="button"
                key={item.id}
                style={{
                  "--folder-accent":
                    projectCovers[item.id]?.folderColor || "#0a84ff"
                }}
                className={`private-sidebar-link private-project-link ${
                  project?.id === item.id ? "active-project" : ""
                }`}
                title={item.title}
                onClick={() => {
                  openProject(item);
                  setSideOpen(false);
                }}
              >
                <Icon name="folder" size={17}/>
                <span>{item.title}</span>
              </button>
            ))}

            <button
              type="button"
              className="private-sidebar-link private-add-link"
              onClick={() => {
                openProjects();
                setSideOpen(false);
              }}
            >
              <Icon name="plus" size={17}/>
              <span>Gestionar proyectos</span>
            </button>
          </div>
</ProjectSidebarSection>
      <ReceivedProjectNavigation
        items={receivedProjects}
        selectedId={receivedProjectId}
        onOpen={item => {
          openReceivedProject(item);
          setSideOpen(false);
        }}
      />
    </>
  );
}
