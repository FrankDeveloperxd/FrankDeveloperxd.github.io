import React from "react";
import { CalendarDays, Target, PenTool } from "lucide-react";
import Icon from "../../../shared/components/WorkspaceIcon.jsx";

import "./GeneralNavigation.css";

export default function GeneralNavigation({
  view,
  openHome,
  openProjects,
  openCalendar,
  openHabits,
  openVault,
  abrirPizarras,
  setSideOpen
}) {
  return (
    <>
      <div className="private-sidebar-group-label">GENERAL</div>

          <nav className="private-sidebar-nav">
            <button
              type="button"
              className={`private-sidebar-link ${view === "home" ? "active" : ""}`}
              onClick={() => {
                openHome();
                setSideOpen(false);
              }}
              title="Dashboard" data-module="dashboard"
            >
              <Icon name="grid" size={19}/>
              <span>Dashboard</span>
            </button>

            <button
              type="button"
              className={`private-sidebar-link ${["projects", "project", "board", "pizarra"].includes(view) ? "active" : ""}`}
              onClick={() => {
                openProjects();
                setSideOpen(false);
              }}
              title="Proyectos" data-module="projects"
            >
              <Icon name="board" size={19}/>
              <span>Proyectos</span>
            </button>
            <button type="button"
              className={`private-sidebar-link ${view === "calendar" ? "active" : ""}`}
              onClick={openCalendar} title="Calendario" data-module="calendar">
              <CalendarDays size={19}/><span>Calendario</span>
            </button>
                      <button
              type="button"
              className={`private-sidebar-link ${view === "habits" ? "active" : ""}`}
              onClick={openHabits}
              title="Hábitos" data-module="habits"
            >
              <Target size={19}/>
              <span>Hábitos</span>
            </button>
            <button
              type="button"
              className={`private-sidebar-link ${view === "vault" ? "active" : ""}`}
              onClick={openVault}
              title="Bóveda" data-module="vault"
            >
              <Icon name="lock" size={19}/>
              <span>Bóveda</span>
            </button>

            <button
              type="button"
              className={"private-sidebar-link" +
                (view === "pizarras" ? " active" : "")}
              onClick={abrirPizarras}
              title="Pizarras"
              data-module="pizarras"
            >
              <PenTool size={19}/>
              <span>Pizarras</span>
            </button>
          </nav>
    </>
  );
}
