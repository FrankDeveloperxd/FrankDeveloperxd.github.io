import {
  convertToExcalidrawElements
} from "@excalidraw/excalidraw";

const colores = {
  tinta: "#334155",
  azul: "#dbeafe",
  verde: "#dcfce7",
  violeta: "#ede9fe",
  amarillo: "#fef3c7",
  rojo: "#fee2e2",
  gris: "#f1f5f9"
};

function figura(
  id, tipo, x, y, ancho, alto,
  texto, fondo = colores.gris
) {
  return {
    id,
    type: tipo,
    x,
    y,
    width: ancho,
    height: alto,
    strokeColor: colores.tinta,
    backgroundColor: fondo,
    fillStyle: "solid",
    roughness: 0,
    strokeWidth: 1,
    label: {
      text: texto,
      fontSize: 17,
      fontFamily: 2
    }
  };
}

function texto(x, y, valor, tamano = 16) {
  return {
    type: "text",
    x,
    y,
    text: valor,
    fontSize: tamano,
    fontFamily: 2,
    strokeColor: colores.tinta
  };
}

function linea(x1, y1, x2, y2) {
  return {
    type: "line",
    x: x1,
    y: y1,
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
    points: [
      [0, 0],
      [x2 - x1, y2 - y1]
    ],
    strokeColor: colores.tinta,
    roughness: 0,
    strokeWidth: 2
  };
}

function flecha(
  x1, y1, x2, y2,
  origen, destino, opciones = {}
) {
  return {
    ...linea(x1, y1, x2, y2),
    type: "arrow",
    endArrowhead: "arrow",
    ...(origen ? { start: { id: origen } } : {}),
    ...(destino ? { end: { id: destino } } : {}),
    ...opciones
  };
}

const plantillas = [

  // 01. DIAGRAMA DE ISHIKAWA

  {
    id: "ishikawa",
    nombre: "Diagrama de Ishikawa",
    elementos: [
      texto(180, 0, "Causa y efecto", 24),

      flecha(20, 190, 620, 190),

      figura(
        "efecto", "rectangle",
        625, 155, 155, 70,
        "Problema", colores.rojo
      ),

      linea(70, 65, 180, 190),
      linea(245, 65, 355, 190),
      linea(420, 65, 530, 190),

      linea(70, 315, 180, 190),
      linea(245, 315, 355, 190),
      linea(420, 315, 530, 190),

      texto(35, 40, "Metodos"),
      texto(220, 40, "Personal"),
      texto(400, 40, "Equipos"),

      texto(30, 325, "Materiales"),
      texto(220, 325, "Entorno"),
      texto(400, 325, "Medicion")
    ]
  },

  // 02. DIAGRAMA DE FLUJO

  {
    id: "flujo",
    nombre: "Diagrama de flujo",
    elementos: [
      figura(
        "inicio", "ellipse",
        120, 0, 160, 65,
        "Inicio", colores.verde
      ),

      figura(
        "proceso", "rectangle",
        120, 115, 160, 65,
        "Proceso", colores.azul
      ),

      figura(
        "decision", "diamond",
        110, 235, 180, 110,
        "¿Valido?", colores.amarillo
      ),

      figura(
        "fin", "ellipse",
        120, 410, 160, 65,
        "Fin", colores.verde
      ),

      figura(
        "error", "rectangle",
        390, 255, 150, 65,
        "Corregir", colores.rojo
      ),

      flecha(200, 65, 200, 115,
        "inicio", "proceso"),

      flecha(200, 180, 200, 235,
        "proceso", "decision"),

      flecha(200, 345, 200, 410,
        "decision", "fin"),

      flecha(290, 290, 390, 290,
        "decision", "error"),

      texto(212, 365, "Si"),
      texto(330, 265, "No")
    ]
  },

  // 03. CASOS DE USO

  {
    id: "casos-uso",
    nombre: "Casos de uso UML",
    elementos: [
      {
        type: "ellipse",
        x: 35,
        y: 100,
        width: 36,
        height: 36,
        strokeColor: colores.tinta,
        roughness: 0
      },

      linea(53, 136, 53, 195),
      linea(17, 155, 89, 155),
      linea(53, 195, 20, 230),
      linea(53, 195, 86, 230),

      texto(20, 245, "Usuario"),

      {
        type: "rectangle",
        x: 180,
        y: 10,
        width: 350,
        height: 330,
        strokeColor: colores.tinta,
        strokeStyle: "dashed",
        backgroundColor: "transparent",
        roughness: 0
      },

      texto(290, 28, "Sistema", 22),

      figura(
        "acceso", "ellipse",
        240, 75, 225, 65,
        "Iniciar sesion", colores.azul
      ),

      figura(
        "consulta", "ellipse",
        240, 165, 225, 65,
        "Consultar datos", colores.azul
      ),

      figura(
        "registro", "ellipse",
        240, 255, 225, 65,
        "Registrar datos", colores.azul
      ),

      linea(89, 155, 240, 108),
      linea(89, 155, 240, 198),
      linea(89, 155, 240, 288)
    ]
  },

  // 04. ENTIDAD RELACION

  {
    id: "entidad-relacion",
    nombre: "Entidad-relacion",
    elementos: [
      figura(
        "usuarios", "rectangle",
        0, 40, 220, 165,
        "USUARIOS\n\nPK: id\nnombre\ncorreo",
        colores.azul
      ),

      figura(
        "pedidos", "rectangle",
        340, 40, 240, 165,
        "PEDIDOS\n\nPK: id\nFK: usuario_id\nfecha",
        colores.verde
      ),

      flecha(
        220, 120, 340, 120,
        "usuarios", "pedidos",
        {
          startArrowhead: "crowfoot_one",
          endArrowhead: "crowfoot_many"
        }
      ),

      texto(245, 85, "1 : N")
    ]
  },

  // 05. ARQUITECTURA DE SOFTWARE

  {
    id: "arquitectura",
    nombre: "Arquitectura de software",
    elementos: [
      figura(
        "cliente", "rectangle",
        0, 75, 190, 100,
        "Frontend\nInterfaz de usuario",
        colores.azul
      ),

      figura(
        "api", "rectangle",
        270, 75, 190, 100,
        "Backend\nAPI REST",
        colores.violeta
      ),

      figura(
        "datos", "rectangle",
        540, 75, 190, 100,
        "Base de datos\nPostgreSQL",
        colores.verde
      ),

      flecha(190, 125, 270, 125,
        "cliente", "api"),

      flecha(460, 125, 540, 125,
        "api", "datos"),

      texto(198, 90, "HTTPS", 14),
      texto(475, 90, "SQL", 14)
    ]
  },

  // 06. MAPA MENTAL

  {
    id: "mapa-mental",
    nombre: "Mapa mental",
    elementos: [
      figura(
        "centro", "ellipse",
        230, 145, 180, 100,
        "Tema principal", colores.violeta
      ),

      figura(
        "idea1", "rectangle",
        0, 0, 150, 65,
        "Idea 1", colores.azul
      ),

      figura(
        "idea2", "rectangle",
        490, 0, 150, 65,
        "Idea 2", colores.verde
      ),

      figura(
        "idea3", "rectangle",
        0, 325, 150, 65,
        "Idea 3", colores.amarillo
      ),

      figura(
        "idea4", "rectangle",
        490, 325, 150, 65,
        "Idea 4", colores.rojo
      ),

      flecha(250, 160, 150, 65,
        "centro", "idea1"),

      flecha(390, 160, 490, 65,
        "centro", "idea2"),

      flecha(250, 230, 150, 325,
        "centro", "idea3"),

      flecha(390, 230, 490, 325,
        "centro", "idea4")
    ]
  },

  // 07. DASHBOARD EMPRESARIAL

  {
    id: "dashboard-empresarial",
    nombre: "Dashboard empresarial",
    elementos: [
      texto(0, 0, "Dashboard empresarial", 28),
      texto(0, 40, "Resumen mensual - Datos de ejemplo", 16),

      figura("kpi-ventas", "rectangle", 0, 85, 230, 100,
        "VENTAS\nS/ 24,500", colores.azul),

      figura("kpi-clientes", "rectangle", 250, 85, 230, 100,
        "CLIENTES\n128", colores.verde),

      figura("kpi-crecimiento", "rectangle", 500, 85, 230, 100,
        "CRECIMIENTO\n+18%", colores.violeta),

      texto(0, 230, "Ventas mensuales", 20),
      texto(390, 230, "Tendencia de crecimiento", 20),

      linea(0, 450, 340, 450),
      linea(0, 275, 0, 450),

      ...[65, 100, 85, 135, 160, 125].map((alto, i) => ({
        type: "rectangle",
        x: 20 + i * 53,
        y: 450 - alto,
        width: 32,
        height: alto,
        backgroundColor: "#3b82f6",
        strokeColor: "#3b82f6",
        fillStyle: "solid",
        roughness: 0,
        roundness: { type: 3 }
      })),

      ...["Ene", "Feb", "Mar", "Abr", "May", "Jun"].map(
        (mes, i) => texto(18 + i * 53, 460, mes, 14)
      ),

      linea(390, 450, 730, 450),
      linea(390, 275, 390, 450),

      ...[
        [400, 420, 460, 365],
        [460, 365, 520, 385],
        [520, 385, 580, 315],
        [580, 315, 640, 340],
        [640, 340, 720, 275]
      ].map(p => ({
        ...linea(...p),
        strokeColor: "#059669",
        strokeWidth: 3
      }))
    ]
  },

  // 08. MATRIZ FODA

  {
    id: "matriz-foda",
    nombre: "Matriz FODA",
    elementos: [
      texto(0, 0, "Analisis estrategico FODA", 26),

      figura("foda-f", "rectangle", 0, 65, 300, 180,
        "FORTALEZAS\n\nRecursos disponibles\nCapacidades internas",
        colores.verde),

      figura("foda-o", "rectangle", 320, 65, 300, 180,
        "OPORTUNIDADES\n\nNuevos mercados\nCrecimiento",
        colores.azul),

      figura("foda-d", "rectangle", 0, 265, 300, 180,
        "DEBILIDADES\n\nLimitaciones internas\nAspectos por mejorar",
        colores.amarillo),

      figura("foda-a", "rectangle", 320, 265, 300, 180,
        "AMENAZAS\n\nCompetencia\nRiesgos externos",
        colores.rojo)
    ]
  },

  // 09. ORGANIGRAMA EMPRESARIAL

  {
    id: "organigrama",
    nombre: "Organigrama empresarial",
    elementos: [
      texto(190, 0, "Estructura organizacional", 26),

      figura("gerencia", "rectangle", 250, 60, 210, 70,
        "Gerencia general", colores.violeta),

      figura("tecnologia", "rectangle", 0, 210, 210, 70,
        "Tecnologia", colores.azul),

      figura("operaciones", "rectangle", 250, 210, 210, 70,
        "Operaciones", colores.verde),

      figura("finanzas", "rectangle", 500, 210, 210, 70,
        "Finanzas", colores.amarillo),

      figura("equipo-ti", "rectangle", 25, 350, 160, 65,
        "Equipo TI", colores.gris),

      figura("equipo-op", "rectangle", 275, 350, 160, 65,
        "Equipo operativo", colores.gris),

      figura("equipo-fin", "rectangle", 525, 350, 160, 65,
        "Contabilidad", colores.gris),

      linea(355, 130, 355, 170),
      linea(105, 170, 605, 170),

      linea(105, 170, 105, 210),
      linea(355, 170, 355, 210),
      linea(605, 170, 605, 210),

      flecha(105, 280, 105, 350, "tecnologia", "equipo-ti"),
      flecha(355, 280, 355, 350, "operaciones", "equipo-op"),
      flecha(605, 280, 605, 350, "finanzas", "equipo-fin")
    ]
  },

  // 10. CRONOGRAMA GANTT

  {
    id: "cronograma-gantt",
    nombre: "Cronograma Gantt",
    elementos: [
      texto(0, 0, "Planificacion del proyecto", 26),

      ...["Ene", "Feb", "Mar", "Abr", "May", "Jun"].map(
        (mes, i) => texto(195 + i * 90, 70, mes, 16)
      ),

      ...Array.from({ length: 7 }, (_, i) =>
        linea(170 + i * 90, 110, 170 + i * 90, 380)
      ),

      ...[
        ["Analisis", 125, 170, 180, "#60a5fa"],
        ["Diseno", 190, 260, 180, "#a78bfa"],
        ["Desarrollo", 255, 350, 270, "#34d399"],
        ["Entrega", 320, 620, 90, "#94a3b8"]
      ].flatMap(([nombre, y, x, ancho, color]) => [
        texto(0, y + 10, nombre, 18),
        {
          type: "rectangle",
          x,
          y,
          width: ancho - 8,
          height: 42,
          backgroundColor: color,
          strokeColor: color,
          fillStyle: "solid",
          roughness: 0,
          roundness: { type: 3 }
        }
      ])
    ]
  },

  // 11. EMBUDO COMERCIAL

  {
    id: "embudo-comercial",
    nombre: "Embudo comercial",
    elementos: [
      texto(95, 0, "Proceso comercial", 26),

      figura("prospectos", "rectangle", 0, 60, 500, 75,
        "Prospectos - 1000", colores.azul),

      figura("contactados", "rectangle", 50, 165, 400, 75,
        "Contactados - 600", colores.violeta),

      figura("propuestas", "rectangle", 100, 270, 300, 75,
        "Propuestas - 250", colores.amarillo),

      figura("ventas", "rectangle", 150, 375, 200, 75,
        "Ventas - 100", colores.verde),

      flecha(250, 135, 250, 165, "prospectos", "contactados"),
      flecha(250, 240, 250, 270, "contactados", "propuestas"),
      flecha(250, 345, 250, 375, "propuestas", "ventas"),

      texto(110, 480, "Conversion total: 10%", 20)
    ]
  },

  // 12. PROCESO POR DEPARTAMENTOS

  {
    id: "proceso-departamentos",
    nombre: "Proceso por departamentos",
    elementos: [
      texto(0, 0, "Flujo de trabajo empresarial", 26),

      ...["Cliente", "Ventas", "Operaciones"].flatMap(
        (nombre, i) => [
          {
            type: "rectangle",
            x: 0,
            y: 60 + i * 145,
            width: 800,
            height: 145,
            backgroundColor: "transparent",
            strokeColor: "#94a3b8",
            roughness: 0
          },
          texto(15, 115 + i * 145, nombre, 18)
        ]
      ),

      linea(155, 60, 155, 495),

      figura("solicitud", "rectangle", 190, 100, 170, 65,
        "Solicitud", colores.azul),

      figura("evaluacion", "rectangle", 385, 245, 170, 65,
        "Evaluacion", colores.violeta),

      figura("entrega", "rectangle", 600, 390, 170, 65,
        "Entrega", colores.verde),

      flecha(275, 165, 470, 245, "solicitud", "evaluacion"),

      flecha(470, 310, 685, 390, "evaluacion", "entrega")
    ]
  }

];

export function crearBibliotecaBasica() {
  return plantillas.map(plantilla => ({
    id: "workspace-" + plantilla.id,
    name: plantilla.nombre,
    status: "unpublished",
    created: Date.now(),
    elements: convertToExcalidrawElements(
      plantilla.elementos
    )
  }));
}
