import { SidebarProjectsProvider } from "./projects/ProjectSidebarSection.jsx";
import React from "react";
import GeneralNavigation from "./general/GeneralNavigation.jsx";
import ProjectNavigation from "./projects/ProjectNavigation.jsx";
import Icon from "../../shared/components/WorkspaceIcon.jsx";

export default function WorkspaceSidebar({
  receivedProjects, receivedProjectId, openReceivedProject,
 sideOpen, setSideOpen, setSideCollapsed, view, openHome, openProjects, openCalendar, openHabits, openVault, abrirPizarras, projects, projectCovers, project, openProject, signOut }) {
  return (
        <SidebarProjectsProvider value={{
projects: projects,
projectCovers: projectCovers,
project: project,
openProject: openProject,
setSideOpen: setSideOpen
}}>
<aside
          id="workspace-sidebar"
          className={`private-sidebar ${sideOpen ? "is-open" : ""}`}
          aria-label="Navegacion del espacio privado"
        >
          <div className="private-sidebar-scroll">

          {/* WORKSPACE BRAND TOGGLE V1 */}
          <button
            type="button"
            className="private-sidebar-brand"
            aria-label="Alternar menú lateral"
            title="Plegar o desplegar menú"
            onClick={() => {
              if (window.matchMedia("(max-width: 800px)").matches) {
                setSideOpen(value => !value);
              } else {
                setSideCollapsed(value => !value);
              }
            }}
          >
            <span className="private-sidebar-mark">
              <Icon name="grid" size={22}/>
            </span>
            <span className="private-sidebar-brand-copy">
              <strong>Mi Workspace</strong>
              <small>Espacio personal</small>
            </span>
          
          </button>

          
          <GeneralNavigation
            view={view}
            openHome={openHome}
            openProjects={openProjects}
            openCalendar={openCalendar}
            openHabits={openHabits}
            openVault={openVault}
            abrirPizarras={abrirPizarras}
            setSideOpen={setSideOpen}
          />

          <ProjectNavigation
  receivedProjects={receivedProjects}
  receivedProjectId={receivedProjectId}
  openReceivedProject={openReceivedProject}
            projects={projects}
            projectCovers={projectCovers}
            project={project}
            openProject={openProject}
            openProjects={openProjects}
            setSideOpen={setSideOpen}
          />

          <div className="private-sidebar-group-label">PROXIMAMENTE</div>
            <div className="private-sidebar-upcoming">
              <Icon name="plus" size={18}/>
              <span>Mas modulos</span>
            </div>
          </div>

          <div className="private-sidebar-bottom">
<button
              type="button"
              className="private-sidebar-logout"
              onClick={signOut}
            >
              <Icon name="logout" size={17}/>
              <span>Cerrar sesion</span>
            </button>
          </div>
        </aside>
</SidebarProjectsProvider>
  );
}
