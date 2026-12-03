import React, {
  useEffect,
  useState,
  useMemo
} from "react";

import EditorPizarra
  from "../editor/EditorPizarra.jsx";

import useAutoguardado
  from "../hooks/useAutoguardado.js";

import useCursoresPizarra
  from "../hooks/useCursoresPizarra.js";

import {
  abrirComoInvitado
} from "../servicios/servicioColaboracionPizarra.js";

import "./CompartirPizarra.css";

function EditorInvitado({ pizarra, token }) {

  const {
    estado,
    error,
    revocado,
    apiEditor,
    alIniciar,
    alCambiar,
    guardarAhora,
    transporteDirecto
  } = useAutoguardado(null, pizarra, token);

  const {
    alMoverCursor,
    previsualizaciones
  } = useCursoresPizarra(
    revocado ? null : token,
    apiEditor,
    "Invitado",
    transporteDirecto
  );

  const inicial = useMemo(() => ({
    elements: pizarra.elementos || [],
    appState: pizarra.estado || {},
    files: pizarra.archivos || {}
  }), [pizarra]);

  return (

    <main className="pizarra-publica">

      <header className="pizarra-publica-cabecera">

        <strong>{pizarra.titulo}</strong>

        <span aria-live="polite">
          {revocado
            ? "Colaboracion finalizada"
            : "Colaboracion activa"}
        </span>

        <small>{estado}</small>

      </header>

      {error && (

        <div
          className="pizarras-error"
          role="alert"
        >
          {error}

          {!revocado && (
            <button
              type="button"
              onClick={() => void guardarAhora()}
            >
              Reintentar
            </button>
          )}

        </div>
      )}

      <div className="pizarra-publica-lienzo">

        <EditorPizarra
          titulo={pizarra.titulo}
          contenidoInicial={inicial}
          soloLectura={revocado}
          colaborando={!revocado}
          alIniciar={alIniciar}
          alCambiar={alCambiar}
          alMoverCursor={alMoverCursor}
          previsualizaciones={previsualizaciones}
        />

      </div>

    </main>
  );
}

export default function PizarraCompartida() {

  const [pizarra, setPizarra] = useState(null);
  const [error, setError] = useState("");

  const token = new URLSearchParams(
    window.location.hash.slice(1)
  ).get("token");

  useEffect(() => {

    let activo = true;

    const controlador = new AbortController();

    setPizarra(null);
    setError("");

    if (!token || !/^[0-9a-f-]{36}$/i.test(token)) {
      setError("Enlace invalido.");
      return;
    }

    abrirComoInvitado(token, controlador.signal)
      .then(datos => {
        if (activo) setPizarra(datos);
      })
      .catch(e => {
        if (activo) setError(e.message);
      });

    return () => {
      activo = false;
      controlador.abort();
    };

  }, [token]);

  if (error) {
    return (
      <main className="pizarra-publica">
        <p role="alert">{error}</p>
      </main>
    );
  }

  if (!pizarra) {
    return (
      <main className="pizarra-publica">
        <p role="status">Conectando con la pizarra...</p>
      </main>
    );
  }

  return (
    <EditorInvitado
      key={token}
      pizarra={pizarra}
      token={token}
    />
  );
}