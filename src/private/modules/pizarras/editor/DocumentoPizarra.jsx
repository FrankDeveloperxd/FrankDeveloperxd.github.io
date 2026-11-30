import React, {
  useEffect,
  useState,
  useMemo
} from "react";

import { PenTool } from "lucide-react";

import EditorPizarra from "./EditorPizarra.jsx";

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
    guardarAhora
  } = useAutoguardado(usuarioId, pizarra);

  const contenidoInicial = useMemo(() => ({
    elements: pizarra.elementos || [],
    appState: pizarra.estado || {}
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
        />

      </div>

    </section>
  );
}
