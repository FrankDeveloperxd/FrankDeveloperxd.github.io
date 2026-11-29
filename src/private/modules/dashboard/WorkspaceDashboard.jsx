import React from "react";

import WorkspaceActivity from "./WorkspaceActivity.jsx";
import ModuleCard from "./components/module-card/ModuleCard.jsx";
import { moduleDefinitions } from "./components/module-card/moduleDefinitions.js";

import "./WorkspaceDashboard.css";

export default function WorkspaceDashboard({
  userId,
  projects = []
}) {
  return (
    <section
      className="wd-dashboard"
      aria-labelledby="wd-modules-title"
    >
      <h2
        id="wd-modules-title"
        className="wd-heading"
      >
        Mis módulos
      </h2>

      <div className="wd-modules">
        {moduleDefinitions.map(definition => (
          <ModuleCard
            key={definition.id}
            definition={definition}
          />
        ))}
      </div>

      <WorkspaceActivity
        userId={userId}
        projects={projects}
      />
    </section>
  );
}
