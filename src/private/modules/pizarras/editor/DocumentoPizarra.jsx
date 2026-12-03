import React, {
  useEffect,
  useState,
  useMemo
} from "react";

import { PenTool } from "lucide-react";

import EditorPizarra from "./EditorPizarra.jsx";
import CompartirPizarra from "../compartir/CompartirPizarra.jsx";

import useCursoresPizarra
  from "../hooks/useCursoresPizarra.js";

import {
  consultarEnlacePizarra
} from "../servicios/servicioCompartirPizarra.js";

import useAutoguardado
  from "../hooks/useAutoguardado.js";

function leerTema() {
  return document.documentElement.getAttribute(
    "data-workspace-theme"
  ) === "tinta" ? "dark" : "light";
}

export default function DocumentoPizarra({
  usuarioId,
  pizarra,
  tituloVisible = pizarra.titulo
}) {

  const [temaGeneral, setTema] = useState(leerTema);
  const [compartiendo, setCompartiendo] = useState(false);
  const [tokenColaboracion, setTokenColaboracion] = useState(null);

  const claveTema = "workspace-tema-pizarras:" + usuarioId;

  const [preferenciaTema, setPreferenciaTema] = useState(() => {
    try {
      const valor = localStorage.getItem(claveTema);

      return ["auto", "light", "dark"].includes(valor)
        ? valor
        : "auto";
    } catch {
      return "auto";
    }
  });

  const tema = preferenciaTema === "auto"
    ? temaGeneral
    : preferenciaTema;

  function cambiarTemaPizarra(valor) {

    if (!["auto", "light", "dark"].includes(valor)) return;

    setPreferenciaTema(valor);

    try {
      localStorage.setItem(claveTema, valor);
    } catch {}
  }

  const {
    error,
    alCambiar,
    guardarAhora,
    alIniciar,
    apiEditor,
    transporteDirecto
  } = useAutoguardado(usuarioId, pizarra);

  useEffect(() => {

    let activo = true;

    consultarEnlacePizarra(pizarra.id)
      .then(enlace => {
        if (activo) {
          setTokenColaboracion(
            enlace.activo ? enlace.token : null
          );
        }
      })
      .catch(() => {});

    return () => {
      activo = false;
    };

  }, [pizarra.id]);

  const {
    alMoverCursor,
    previsualizaciones
  } = useCursoresPizarra(
    tokenColaboracion,
    apiEditor,
    "Propietario",
    transporteDirecto
  );

  const contenidoInicial = useMemo(() => ({
    elements: pizarra.elementos || [],
    appState: pizarra.estado || {},
    files: pizarra.archivos || {}
  }), [pizarra.id]);

  useEffect(() => {

    const raiz = document.documentElement;

    const observador = new MutationObserver(() => {
      setTema(leerTema());
    });

    observador.observe(raiz, {
      attributes: true,
      attributeFilter: ["data-workspace-theme"]
    });

    setTema(leerTema());

    return () => observador.disconnect();

  }, []);

  return (
    <section
      className="pizarras-modulo"
      data-tema-pizarra={tema}
    >

      <header className="pizarras-cabecera">

        <div className="pizarras-identidad">

          <span className="pizarras-icono">
            <PenTool size={23}/>
          </span>

          <div className="pizarras-titulo">
            <small>PIZARRA DIGITAL</small>

            <h2 title={tituloVisible}>
              {tituloVisible}
            </h2>
          </div>

        </div>

      <label className="pizarras-selector-tema">
          <span>Tema de pizarra</span>

          <select
            aria-label="Tema de pizarra"
            value={preferenciaTema}
            onChange={e => cambiarTemaPizarra(e.target.value)}
          >
            <option value="auto">Automático</option>
            <option value="light">Siempre claro</option>
            <option value="dark">Siempre oscuro</option>
          </select>
        </label>

      </header>

      {error && (
        <div className="pizarras-error" role="alert">
          <span>{error}</span>

          <button
            type="button"
            className="ps-icon-button"
            onClick={() => void guardarAhora()}
          >
            Reintentar
          </button>
        </div>
      )}

      <div className="pizarras-lienzo">

        <EditorPizarra
          titulo={tituloVisible}
          tema={tema}
          contenidoInicial={contenidoInicial}
          alCambiar={alCambiar}
          alIniciar={alIniciar}
          colaborando={Boolean(tokenColaboracion)}
          alMoverCursor={alMoverCursor}
          previsualizaciones={previsualizaciones}
          alCompartir={() => setCompartiendo(true)}
        />

      </div>

      {compartiendo && (
        <CompartirPizarra
          pizarraId={pizarra.id}
          guardarAhora={guardarAhora}
          alCambiarEnlace={setTokenColaboracion}
          alCerrar={() => setCompartiendo(false)}
        />
      )}

    </section>
  );
}
