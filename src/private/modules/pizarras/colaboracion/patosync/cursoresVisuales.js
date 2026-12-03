import {
  CaptureUpdateAction,
  sceneCoordsToViewportCoords
} from "@excalidraw/excalidraw";

const COLORES = [
  "#2563eb",
  "#7c3aed",
  "#059669",
  "#db2777",
  "#0891b2",
  "#c2410c"
];

function obtenerColor(id) {
  return COLORES[
    (parseInt(id.slice(0, 6), 16) || 0) %
    COLORES.length
  ];
}

function crearCursor(id, nombre) {

  const nodo = document.createElement("div");
  const color = obtenerColor(id);

  Object.assign(nodo.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: "max-content",
    pointerEvents: "none",
    userSelect: "none",
    transition: "none"
  });

  const flecha = document.createElement("div");

  Object.assign(flecha.style, {
    width: "17px",
    height: "21px",
    background: color,
    clipPath: "polygon(0 0, 100% 65%, 48% 65%, 30% 100%)"
  });

  const etiqueta = document.createElement("span");

  etiqueta.textContent = nombre;

  Object.assign(etiqueta.style, {
    display: "block",
    marginLeft: "12px",
    padding: "3px 6px",
    borderRadius: "5px",
    background: color,
    color: "#ffffff",
    font: "500 11px system-ui, sans-serif",
    whiteSpace: "nowrap"
  });

  nodo.append(flecha, etiqueta);

  return nodo;
}

function claveVista(estado) {

  return [
    estado.scrollX,
    estado.scrollY,
    estado.zoom?.value,
    estado.offsetLeft,
    estado.offsetTop,
    estado.width,
    estado.height
  ].join("|");
}

export function crearCapaCursores(
  apiEditor,
  participantes
) {

  const nodos = new Map();

  let capa = null;
  let apiActual = null;
  let raiz = null;
  let cuadro = 0;
  let presencia = null;
  let vista = "";
  let cambioVista = true;
  let cancelarCambio = null;
  let observador = null;
  let destruido = false;

  function invalidarVista() {

    cambioVista = true;
    mostrar();
  }

  function montar(api) {

    if (
      capa?.isConnected &&
      apiActual === api
    ) return true;

    desmontar();

    const editores =
      document.querySelectorAll(".editor-pizarra");

    // Evitar colocar cursores en otro editor.
    if (editores.length !== 1) return false;

    raiz = editores[0];
    apiActual = api;

    capa = document.createElement("div");

    capa.className = "patosync-cursores";
    capa.setAttribute("aria-hidden", "true");

    Object.assign(capa.style, {
      position: "absolute",
      inset: "0",
      overflow: "hidden",
      pointerEvents: "none",
      contain: "layout paint",
      zIndex: "4"
    });

    raiz.appendChild(capa);

    cancelarCambio = api.onChange(
      (_, estado) => {

        const nuevaVista = claveVista(estado);

        if (nuevaVista !== vista) {

          vista = nuevaVista;
          invalidarVista();
        }
      }
    );

    observador = new ResizeObserver(invalidarVista);
    observador.observe(raiz);

    window.addEventListener(
      "scroll",
      invalidarVista,
      true
    );

    return true;
  }

  function desmontar() {

    cancelarCambio?.();
    cancelarCambio = null;

    observador?.disconnect();
    observador = null;

    window.removeEventListener(
      "scroll",
      invalidarVista,
      true
    );

    capa?.remove();

    nodos.clear();

    capa = null;
    raiz = null;
    apiActual = null;
    presencia = null;
    cambioVista = true;
  }

  function renderizar() {

    cuadro = 0;

    if (destruido) return;

    const api = apiEditor.current;

    if (!api) return;

    if (!montar(api)) {

      // Respaldo nativo si no podemos identificar
      // un unico contenedor del editor.

      api.updateScene({
        collaborators: new Map(
          [...participantes].map(([id, datos]) => [
            id,
            datos.cursor
          ])
        ),
        captureUpdate: CaptureUpdateAction.NEVER
      });

      return;
    }

    const estado = api.getAppState();
    const rect = raiz.getBoundingClientRect();

    vista = claveVista(estado);

    // Eliminar cursores que ya no existen.

    for (const [id, nodo] of nodos) {

      if (!participantes.has(id)) {

        nodo.remove();
        nodos.delete(id);
      }
    }

    // Actualizar solamente las posiciones HTML.

    for (const [id, datos] of participantes) {

      let nodo = nodos.get(id);
      const nuevo = !nodo;

      if (nuevo) {

        nodo = crearCursor(
          id,
          datos.cursor.username || "Invitado"
        );

        nodos.set(id, nodo);
        capa.appendChild(nodo);
      }

      const punto = datos.cursor.pointer;

      const posicion = sceneCoordsToViewportCoords({
        sceneX: punto.x,
        sceneY: punto.y
      }, estado);

      const x = posicion.x - rect.left;
      const y = posicion.y - rect.top;

      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) continue;

      const duracion =
        datos.cursor.button === "down" ? 20 : 32;

      nodo.style.transition =
        nuevo || cambioVista
          ? "none"
          : `transform ${duracion}ms linear`;

      nodo.style.transform =
        `translate3d(${x}px, ${y}px, 0)`;
    }

    cambioVista = false;

    // Actualizar avatares solo si cambia
    // la lista de participantes.

    const nuevaPresencia = [
      ...participantes.keys()
    ].sort().join("|");

    if (presencia !== nuevaPresencia) {

      presencia = nuevaPresencia;

      api.updateScene({
        collaborators: new Map(
          [...participantes].map(([id, datos]) => [

            id,

            {
              socketId: id,
              username: datos.cursor.username,
              color: {
                background: obtenerColor(id),
                stroke: obtenerColor(id)
              }
            }
          ])
        ),
        captureUpdate: CaptureUpdateAction.NEVER
      });
    }
  }

  function mostrar() {

    if (destruido || cuadro) return;

    cuadro = requestAnimationFrame(renderizar);
  }

  function destruir() {

    destruido = true;

    cancelAnimationFrame(cuadro);
    cuadro = 0;

    desmontar();
  }

  return {
    mostrar,
    destruir
  };
}