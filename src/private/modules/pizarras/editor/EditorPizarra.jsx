import React from "react";
import { createPortal } from "react-dom";
import { X, StickyNote, Maximize, Minimize } from "lucide-react";

import {
  Excalidraw,
  MainMenu,
  convertToExcalidrawElements,
  CaptureUpdateAction
} from "@excalidraw/excalidraw";

import "@excalidraw/excalidraw/index.css";
import "./EditorPizarra.css";
import {
  crearBibliotecaBasica
} from "../biblioteca/diagramasBasicos.js";

const opcionesInterfaz = {
  canvasActions: {
    loadScene: false,
    saveToActiveFile: true,
    saveAsImage: true,
    export: false,
    toggleTheme: false,
    clearCanvas: true,
    changeViewBackgroundColor: true
  }
};


function CerrarMermaid() {
  const [destino, setDestino] = React.useState(null);

  React.useEffect(() => {
    let cuadro = null;
    let anterior = null;

    function buscarDialogo() {
      const dialogo = document.querySelector(
        ".excalidraw-modal-container .ttd-dialog"
      );

      const destino =
        dialogo?.querySelector(".dialog-mermaid-title") &&
        !dialogo.querySelector(".Dialog__close")
          ? dialogo.querySelector(".Modal__content > .Island")
          : null;

      if (destino !== anterior) {
        anterior = destino;
        setDestino(destino);
      }
    }

    function programarRevision() {
      if (cuadro !== null) return;

      cuadro = requestAnimationFrame(() => {
        cuadro = null;
        buscarDialogo();
      });
    }

    const observador = new MutationObserver(programarRevision);

    observador.observe(document.body, {
      childList: true,
      subtree: true
    });

    buscarDialogo();

    return () => {
      observador.disconnect();

      if (cuadro !== null) {
        cancelAnimationFrame(cuadro);
      }
    };
  }, []);

  if (!destino) return null;

  return createPortal(
    <button
      type="button"
      className="pizarra-cerrar-mermaid"
      aria-label="Cerrar Mermaid"
      title="Cerrar"
      onClick={() => {
        const dialogo = destino.closest(".ttd-dialog");

        dialogo?.querySelector(".Modal__background")?.click();
      }}
    >
      <X size={20} strokeWidth={2}/>
    </button>,
    destino
  );
}


const coloresNotas = [
  ["Amarillo", "#fef3c7"],
  ["Azul", "#dbeafe"],
  ["Verde", "#dcfce7"],
  ["Rosa", "#fce7f3"],
  ["Violeta", "#ede9fe"]
];

function HerramientaNotaAdhesiva({
  contenedor,
  api
}) {

  const [barra, setBarra] = React.useState(null);
  const [abierta, setAbierta] = React.useState(false);

  const menu = React.useRef(null);

  React.useEffect(() => {

    const raiz = contenedor.current;
    if (!raiz) return;

    function buscarBarra() {
      const destino = raiz.querySelector(
        ".App-toolbar > .Stack_horizontal"
      );

      setBarra(anterior =>
        anterior === destino ? anterior : destino
      );
    }

    const observador = new MutationObserver(buscarBarra);

    observador.observe(raiz, {
      childList: true,
      subtree: true
    });

    buscarBarra();

    return () => observador.disconnect();

  }, [contenedor]);

  React.useEffect(() => {

    if (!abierta) return;

    function cerrarFuera(evento) {
      if (!menu.current?.contains(evento.target)) {
        setAbierta(false);
      }
    }

    function cerrarEscape(evento) {
      if (evento.key === "Escape") {
        setAbierta(false);
      }
    }

    document.addEventListener(
      "pointerdown", cerrarFuera, true
    );

    document.addEventListener(
      "keydown", cerrarEscape
    );

    return () => {
      document.removeEventListener(
        "pointerdown", cerrarFuera, true
      );

      document.removeEventListener(
        "keydown", cerrarEscape
      );
    };

  }, [abierta]);

  function insertarNota(color) {

    const motor = api.current;
    if (!motor) return;

    const estado = motor.getAppState();

    if (estado.viewModeEnabled) return;

    const zoom = estado.zoom.value || 1;
    const tamano = 190;

    const x =
      estado.width / (2 * zoom) -
      estado.scrollX - tamano / 2;

    const y =
      estado.height / (2 * zoom) -
      estado.scrollY - tamano / 2;

    const elementos = convertToExcalidrawElements([
      {
        type: "rectangle",
        x,
        y,
        width: tamano,
        height: tamano,
        backgroundColor: color,
        strokeColor: color,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
        roundness: null,

        label: {
          text: "Nueva nota",
          fontSize: 20,
          fontFamily: 2,
          textAlign: "center",
          verticalAlign: "middle",
          strokeColor: "#1e1e1e"
        }
      }
    ]).map(elemento => ({
      ...elemento,
      index: null,
      ...(elemento.type === "text"
        ? { strokeColor: "#1e1e1e" }
        : {})
    }));

    const nota = elementos.find(
      elemento => elemento.type === "rectangle"
    );

    motor.setActiveTool({
      type: "selection"
    });

    motor.updateScene({
      elements: [
        ...motor.getSceneElementsIncludingDeleted(),
        ...elementos
      ],

      appState: {
        selectedElementIds: {
          [nota.id]: true
        },
        selectedGroupIds: {},
        editingGroupId: null
      },

      captureUpdate: CaptureUpdateAction.IMMEDIATELY
    });

    setAbierta(false);
  }

  if (!barra) return null;

  return createPortal(
    <div
      ref={menu}
      className="pizarra-notas-herramienta"
      onPointerDown={evento => evento.stopPropagation()}
    >
      <button
        type="button"
        className={
          "pizarra-notas-boton" +
          (abierta ? " activa" : "")
        }
        title="Nota adhesiva"
        aria-label="Insertar nota adhesiva"
        aria-expanded={abierta}
        onClick={() => setAbierta(valor => !valor)}
      >
        <StickyNote size={19} strokeWidth={1.8}/>
      </button>

      {abierta && (
        <div className="pizarra-notas-paleta">
          <span>Color de la nota</span>

          <div className="pizarra-notas-colores">
            {coloresNotas.map(([nombre, color]) => (
              <button
                key={nombre}
                type="button"
                title={nombre}
                aria-label={"Insertar nota " + nombre}
                style={{ backgroundColor: color }}
                onClick={() => insertarNota(color)}
              />
            ))}
          </div>
        </div>
      )}
    </div>,
    barra
  );
}

export default function EditorPizarra({
  titulo = "Nueva pizarra",
  tema = "light",
  contenidoInicial,
  soloLectura = false,
  alCambiar,
  alIniciar
}) {
  const contenedorEditor = React.useRef(null);
  const apiEditor = React.useRef(null);

  const [pantallaCompleta, setPantallaCompleta] =
    React.useState(false);

  const pantallaPropia = React.useRef(false);

  async function alternarPantallaCompleta() {

    if (pantallaCompleta) {

      if (
        pantallaPropia.current &&
        document.fullscreenElement === document.documentElement
      ) {
        try {
          await document.exitFullscreen();
        } catch {
          return;
        }
      }

      pantallaPropia.current = false;
      setPantallaCompleta(false);
      return;
    }

    setPantallaCompleta(true);

    if (
      !document.fullscreenElement &&
      document.documentElement.requestFullscreen
    ) {
      pantallaPropia.current = true;

      try {
        await document.documentElement.requestFullscreen();
      } catch {
        pantallaPropia.current = false;
      }
    }
  }

  React.useEffect(() => {

    function sincronizar() {
      if (
        pantallaPropia.current &&
        !document.fullscreenElement
      ) {
        pantallaPropia.current = false;
        setPantallaCompleta(false);
      }
    }

    function manejarEscape(evento) {
      if (
        evento.key === "Escape" &&
        !document.fullscreenElement &&
        !document.querySelector(".excalidraw-modal-container")
      ) {
        setPantallaCompleta(false);
      }
    }

    document.addEventListener(
      "fullscreenchange", sincronizar
    );

    document.addEventListener(
      "keydown", manejarEscape
    );

    return () => {

      document.removeEventListener(
        "fullscreenchange", sincronizar
      );

      document.removeEventListener(
        "keydown", manejarEscape
      );

      if (
        pantallaPropia.current &&
        document.fullscreenElement === document.documentElement
      ) {
        void document.exitFullscreen().catch(() => {});
      }

      pantallaPropia.current = false;
    };

  }, []);

  React.useEffect(() => {
    const cuadro = requestAnimationFrame(() => {
      apiEditor.current?.refresh?.();
    });

    return () => cancelAnimationFrame(cuadro);

  }, [pantallaCompleta]);

  const iniciarEditor = React.useCallback(motor => {
    apiEditor.current = motor;
    alIniciar?.(motor);
  }, [alIniciar]);

  const [datosIniciales] = React.useState(() =>
    Promise.resolve(contenidoInicial).then(datos => {
      const biblioteca = new Map(
        crearBibliotecaBasica().map(item => [item.id, item])
      );

      for (const item of datos?.libraryItems || []) {
        biblioteca.set(item.id, item);
      }

      return {
        ...(datos || {}),
        libraryItems: [...biblioteca.values()]
      };
    })
  );

  return (
    <div
      className={
        "editor-pizarra" +
        (pantallaCompleta ? " editor-pizarra-completa" : "")
      }
      ref={contenedorEditor}
    >
      {!soloLectura && (
        <HerramientaNotaAdhesiva
          contenedor={contenedorEditor}
          api={apiEditor}
        />
      )}
      <CerrarMermaid/>

      <Excalidraw
        name={titulo}
        langCode="es-ES"
        theme={tema}
        initialData={datosIniciales}
        viewModeEnabled={soloLectura}
        UIOptions={opcionesInterfaz}
        handleKeyboardGlobally={false}
        validateEmbeddable={() => false}
        excalidrawAPI={iniciarEditor}

        renderTopRightUI={() => (
          <button
            type="button"
            className="pizarra-boton-pantalla"
            aria-pressed={pantallaCompleta}
            aria-label={
              pantallaCompleta
                ? "Salir de pantalla completa"
                : "Pantalla completa"
            }
            title={
              pantallaCompleta
                ? "Salir de pantalla completa"
                : "Pantalla completa"
            }
            onClick={alternarPantallaCompleta}
          >
            {pantallaCompleta
              ? <Minimize size={18} strokeWidth={1.8}/>
              : <Maximize size={18} strokeWidth={1.8}/>
            }
          </button>
        )}
        onChange={alCambiar}
      >
        <MainMenu>

          {!soloLectura && (
            <MainMenu.DefaultItems.SaveToActiveFile/>
          )}

          <MainMenu.DefaultItems.SaveAsImage/>

          <MainMenu.DefaultItems.SearchMenu/>

          {!soloLectura && (
            <>
              <MainMenu.Separator/>
              <MainMenu.DefaultItems.ClearCanvas/>
              <MainMenu.DefaultItems.ChangeCanvasBackground/>
            </>
          )}

        </MainMenu>
      </Excalidraw>

    </div>
  );
}