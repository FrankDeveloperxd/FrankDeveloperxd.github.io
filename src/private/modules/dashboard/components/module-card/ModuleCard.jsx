import React from "react";
import "./ModuleCard.css";

export default function ModuleCard({ definition }) {
  const {
    id,
    name,
    description,
    icon: Icon,
    colors
  } = definition;

  return (
    <article
      className="wd-studio-card"
      data-module={id}
      style={{
        "--studio-bg": colors.base,
        "--studio-deep": colors.deep,
        "--studio-edge": colors.edge,
        "--studio-pattern": colors.pattern
      }}
    >

      <div className="wd-studio-pattern" aria-hidden="true">
        <span/>
        <span/>
        <span/>
      </div>

      <span className="wd-studio-icon">
        <Icon
          size={25}
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </span>

      <div className="wd-studio-copy">
        <h3>{name}</h3>
        <p>{description}</p>
      </div>

    </article>
  );
}
