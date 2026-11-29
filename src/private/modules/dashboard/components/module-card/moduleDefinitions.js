import {
  Columns3,
  CalendarDays,
  Target,
  Lock
} from "lucide-react";

export const moduleDefinitions = [
  {
    id: "projects",
    name: "Proyectos",
    description: "Tableros, tareas y notas.",
    icon: Columns3,
    colors: {
      base: "#2458c6",
      deep: "#183d95",
      edge: "#142f73",
      pattern: "#3065d2"
    }
  },
  {
    id: "calendar",
    name: "Calendario",
    description: "Eventos y próximos planes.",
    icon: CalendarDays,
    colors: {
      base: "#7546bd",
      deep: "#55318f",
      edge: "#442570",
      pattern: "#8255c8"
    }
  },
  {
    id: "habits",
    name: "Hábitos",
    description: "Rutina y progreso diario.",
    icon: Target,
    colors: {
      base: "#087e70",
      deep: "#07594f",
      edge: "#03473e",
      pattern: "#117f73"
    }
  },
  {
    id: "vault",
    name: "Bóveda",
    description: "Contraseñas y credenciales.",
    icon: Lock,
    colors: {
      base: "#a33855",
      deep: "#79243d",
      edge: "#5c1c2e",
      pattern: "#b34663"
    }
  }
];
