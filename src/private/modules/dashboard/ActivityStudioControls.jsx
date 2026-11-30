import React, {
  useState,
  useEffect,
  useRef,
  useId
} from "react";

import {
  Folder,
  Layers,
  ChevronDown,
  Search,
  Check
} from "lucide-react";

const palettes = [
  { id: "blue", name: "Azul", color: "#2458c6" },
  { id: "green", name: "Verde", color: "#15803d" },
  { id: "purple", name: "Violeta", color: "#7546bd" },
  { id: "teal", name: "Turquesa", color: "#087e70" },
  { id: "orange", name: "Naranja", color: "#b45309" },
  { id: "red", name: "Rojo", color: "#b93853" },
  { id: "pink", name: "Rosa", color: "#be185d" },
  { id: "indigo", name: "Indigo", color: "#4338ca" }
];

function readPalette(userId) {
  try {
    const value = localStorage.getItem(
      "workspace-activity-palette:" + userId
    );

    return palettes.some(item => item.id === value)
      ? value
      : "blue";

  } catch {
    return "blue";
  }
}

export function useActivityPalette(userId) {
  const [preference, setPreference] = useState(() => ({
    userId,
    color: readPalette(userId)
  }));

  const color = preference.userId === userId
    ? preference.color
    : readPalette(userId);

  function changeColor(next) {
    if (!palettes.some(item => item.id === next)) {
      return;
    }

    setPreference({
      userId,
      color: next
    });

    try {
      localStorage.setItem(
        "workspace-activity-palette:" + userId,
        next
      );
    } catch {
      // Mantener la preferencia durante esta sesion.
    }
  }

  return [color, changeColor];
}

function usePopup() {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    if (!open) return;

    function outside(event) {
      if (!root.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function escape(event) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }

    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return {
    open,
    setOpen,
    root,
    trigger
  };
}

function flattenOptions(children) {
  return React.Children.toArray(children).flatMap(child => {
    if (!React.isValidElement(child)) return [];

    if (child.type === "optgroup") {
      return flattenOptions(child.props.children);
    }

    if (child.type !== "option") return [];

    return [{
      value: String(child.props.value ?? child.props.children),
      label: React.Children.toArray(child.props.children)
        .join(""),
      disabled: Boolean(child.props.disabled)
    }];
  });
}

function selectValue(ref, value) {
  const element = ref.current;

  if (!element || element.value === value) return;

  element.value = value;

  element.dispatchEvent(
    new Event("change", { bubbles: true })
  );
}

export function ActivityProjectFilter({
  projects = [],
  children,
  ...props
}) {
  const popup = usePopup();
  const native = useRef(null);
  const searchRef = useRef(null);
  const menuId = useId();

  const [search, setSearch] = useState("");

  const options = flattenOptions(children);

  const current = options.find(
    item => item.value === String(props.value)
  );

  const visible = options.filter(item =>
    item.label.toLowerCase().includes(
      search.trim().toLowerCase()
    )
  );

  function folderColor(value) {
    const project = projects.find(
      item => String(item.id) === value
    );

    return (
      project?.appearance?.folderColor ||
      project?.appearance?.iconColor ||
      project?.appearance?.color ||
      "#0a84ff"
    );
  }

  useEffect(() => {
    if (popup.open) {
      searchRef.current?.focus();
    } else {
      setSearch("");
    }
  }, [popup.open]);

  return (
    <div className="was-project-control" ref={popup.root}>

      <select
        {...props}
        ref={native}
        className="was-native"
        tabIndex={-1}
        aria-hidden="true"
      >
        {children}
      </select>

      <button
        ref={popup.trigger}
        type="button"
        className="was-control was-project-trigger"
        disabled={props.disabled}
        aria-expanded={popup.open}
        aria-controls={menuId}
        onClick={() => popup.setOpen(!popup.open)}
      >
        <Folder
          size={16}
          style={{
            color: current
              ? folderColor(current.value)
              : "#0a84ff"
          }}
        />

        <span>{current?.label || "Todos los proyectos"}</span>

        <ChevronDown size={14}/>
      </button>

      {popup.open && (
        <div className="was-popup was-project-popup" id={menuId}>

          <div className="was-search">
            <Search size={15}/>

            <input
              ref={searchRef}
              value={search}
              aria-label="Buscar proyecto"
              placeholder="Buscar proyecto..."
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <div className="was-project-options">
            {visible.map(option => {
              const active =
                option.value === String(props.value);

              const project = projects.find(
                item => String(item.id) === option.value
              );

              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={option.disabled}
                  className={
                    "was-project-option" +
                    (active ? " is-active" : "")
                  }
                  aria-pressed={active}
                  onClick={() => {
                    selectValue(native, option.value);
                    popup.setOpen(false);
                    popup.trigger.current?.focus();
                  }}
                >
                  {project ? (
                    <Folder
                      size={16}
                      style={{ color: folderColor(option.value) }}
                    />
                  ) : (
                    <Layers size={16}/>
                  )}

                  <span>{option.label}</span>

                  {active && <Check size={15}/>}
                </button>
              );
            })}

            {!visible.length && (
              <p className="was-empty">Sin resultados</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ActivityTypeFilter({
  children,
  ...props
}) {
  const native = useRef(null);
  const options = flattenOptions(children);

  return (
    <div className="was-types" role="group" aria-label="Tipo de actividad">

      <select
        {...props}
        ref={native}
        className="was-native"
        tabIndex={-1}
        aria-hidden="true"
      >
        {children}
      </select>

      {options.map(option => {
        const active =
          option.value === String(props.value);

        const label = option.label
          .replace(/^Toda la actividad$/i, "Todo")
          .replace(/^Solo tareas$/i, "Tareas")
          .replace(/^Solo notas$/i, "Notas");

        return (
          <button
            key={option.value}
            type="button"
            disabled={props.disabled || option.disabled}
            aria-pressed={active}
            className={active ? "is-active" : ""}
            onClick={() => selectValue(native, option.value)}
          >
            {label}
          </button>
        );
      })}

    </div>
  );
}

export function ActivityPalettePicker({
  value,
  onChange
}) {
  const popup = usePopup();
  const menuId = useId();

  const current = palettes.find(
    item => item.id === value
  ) || palettes[0];

  return (
    <div className="was-palette-control" ref={popup.root}>

      <button
        ref={popup.trigger}
        type="button"
        className="was-control was-color-trigger"
        aria-label="Cambiar color de actividad"
        title="Cambiar color de actividad"
        aria-expanded={popup.open}
        aria-controls={menuId}
        onClick={() => popup.setOpen(!popup.open)}
      >
        <span
          className="was-color-preview"
          style={{ background: current.color }}
        />

        <ChevronDown size={13}/>
      </button>

      {popup.open && (
        <div className="was-popup was-palette-popup" id={menuId}>

          <strong>Color de actividad</strong>

          <div className="was-swatches">
            {palettes.map(item => (
              <button
                key={item.id}
                type="button"
                title={item.name}
                aria-label={item.name}
                aria-pressed={value === item.id}
                style={{ background: item.color }}
                onClick={() => {
                  onChange(item.id);
                  popup.setOpen(false);
                  popup.trigger.current?.focus();
                }}
              >
                {value === item.id && <Check size={17}/>}
              </button>
            ))}
          </div>

        </div>
      )}

    </div>
  );
}
