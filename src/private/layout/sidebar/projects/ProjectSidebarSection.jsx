import React, {
  createContext,
  useContext,
  useEffect,
  useId,
  useState
} from "react";

import {
  ChevronDown,
  Share2
} from "lucide-react";

import Icon from "../../../shared/components/WorkspaceIcon.jsx";
import { supabase } from "../../../shared/services/client";

const SidebarProjectsContext = createContext(null);

export function SidebarProjectsProvider({
  value,
  children
}) {
  return (
    <SidebarProjectsContext.Provider value={value}>
      {children}
    </SidebarProjectsContext.Provider>
  );
}

export function ProjectSidebarSection({
  title,
  children
}) {
  const [expanded, setExpanded] = useState(true);
  const contentId = useId();

  return (
    <section className="wps-sidebar-section">

      <button
        type="button"
        className="wps-section-toggle"
        aria-expanded={expanded}
        aria-controls={contentId}
        aria-label={title}
        title={title}
        onClick={() => setExpanded(value => !value)}
      >
        <span>{title}</span>

        <ChevronDown
          size={14}
          className={
            expanded
              ? "wps-section-chevron"
              : "wps-section-chevron is-folded"
          }
        />
      </button>

      <div
        id={contentId}
        className="wps-section-body"
        hidden={!expanded}
      >
        {children}
      </div>

    </section>
  );
}

// ==========================================
// PROYECTOS PROPIOS QUE HAN SIDO COMPARTIDOS
// ==========================================

function useOwnedSharedProjects(projects) {
  const projectKey = projects
    .map(item => item.id)
    .sort()
    .join(",");

  const [snapshot, setSnapshot] = useState({
    key: "",
    ids: [],
    loading: true,
    error: false
  });

  useEffect(() => {
    let active = true;
    let running = false;
    let pending = false;

    async function refresh() {
      if (!active) return;

      if (running) {
        pending = true;
        return;
      }

      running = true;

      try {
        if (!projectKey) {
          setSnapshot({
            key: projectKey,
            ids: [],
            loading: false,
            error: false
          });

          return;
        }

        const { data, error } = await supabase.rpc(
          "list_owned_shared_projects"
        );

        if (error) throw error;

        if (active) {
          setSnapshot({
            key: projectKey,
            ids: Array.isArray(data) ? data : [],
            loading: false,
            error: false
          });
        }

      } catch (error) {
        console.error(
          "Error consultando proyectos compartidos:",
          error
        );

        if (active) {
          setSnapshot({
            key: projectKey,
            ids: [],
            loading: false,
            error: true
          });
        }

      } finally {
        running = false;

        if (pending && active) {
          pending = false;
          void refresh();
        }
      }
    }

    void refresh();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    }, 10000);

    window.addEventListener(
      "workspace-project-sharing-changed",
      refresh
    );

    window.addEventListener("focus", refresh);

    return () => {
      active = false;

      clearInterval(timer);

      window.removeEventListener(
        "workspace-project-sharing-changed",
        refresh
      );

      window.removeEventListener("focus", refresh);
    };
  }, [projectKey]);

  const current = snapshot.key === projectKey;

  return {
    ids: current ? snapshot.ids : [],
    loading: !current || snapshot.loading,
    error: current && snapshot.error
  };
}

export function SharedSidebarSection({ children }) {
  const context = useContext(SidebarProjectsContext);

  const projects = context?.projects || [];
  const projectCovers = context?.projectCovers || {};

  const { ids, loading, error } =
    useOwnedSharedProjects(projects);

  const sharedIds = new Set(ids);

  const outgoing = projects.filter(
    item => sharedIds.has(item.id)
  );

  return (
    <ProjectSidebarSection title="PROYECTOS COMPARTIDOS">

      {outgoing.length > 0 && (
        <div className="private-sidebar-projects">

          {outgoing.map(item => (
            <button
              key={item.id}
              type="button"
              className={
                "private-sidebar-link private-project-link" +
                (
                  context?.project?.id === item.id
                    ? " active-project"
                    : ""
                )
              }
              style={{
                "--folder-accent":
                  projectCovers[item.id]?.folderColor ||
                  item.appearance?.folderColor ||
                  "#0a84ff"
              }}
              title={item.title + " - Compartido por ti"}
              onClick={() => {
                context.openProject(item);
                context.setSideOpen(false);
              }}
            >
              <Icon name="folder" size={17}/>

              <span>{item.title}</span>

              <Share2
                size={13}
                className="wps-outgoing-indicator"
                aria-hidden="true"
              />
            </button>
          ))}

        </div>
      )}

      {children}

      {error && (
        <p className="wps-shared-empty">
          No se pudo consultar los proyectos que compartiste.
        </p>
      )}

      {!children &&
        !outgoing.length &&
        !loading &&
        !error && (
          <p className="wps-shared-empty">
            Sin proyectos compartidos
          </p>
        )}

    </ProjectSidebarSection>
  );
}
