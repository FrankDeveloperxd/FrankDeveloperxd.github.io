import React, {
  useEffect,
  useRef,
  useState
} from "react";

import { createPortal } from "react-dom";

import {
  consultarEnlacePizarra,
  activarEnlacePizarra,
  revocarEnlacePizarra
} from "../servicios/servicioCompartirPizarra.js";

import "./CompartirPizarra.css";

export default function CompartirPizarra({
  pizarraId,
  guardarAhora,
  alCerrar,
  alCambiarEnlace
}) {

  const dialogo = useRef(null);

  const [enlace, setEnlace] = useState(null);
  const [ocupado, setOcupado] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {

    const nodo = dialogo.current;

    nodo.showModal();

    let vigente = true;

    consultarEnlacePizarra(pizarraId)
      .then(datos => {
        if (vigente) setEnlace(datos);
      })
      .catch(e => {
        if (vigente) setError(e.message);
      })
      .finally(() => {
        if (vigente) setOcupado(false);
      });

    return () => {
      vigente = false;
      if (nodo.open) nodo.close();
    };

  }, [pizarraId]);

  useEffect(() => {
    if (!enlace) return;

    alCambiarEnlace?.(
      enlace.activo ? enlace.token : null
    );
  }, [enlace, alCambiarEnlace]);

  const url = enlace?.activo && enlace?.token
    ? new URL(
        "/compartir?tipo=pizarra#token=" +
        encodeURIComponent(enlace.token),
        window.location.origin
      ).href
    : "";

  async function ejecutar(accion) {

    setOcupado(true);
    setError("");
    setMensaje("");

    try {

      if (accion === "activar") {

        if (!(await guardarAhora())) {
          throw new Error(
            "No se pudo guardar la pizarra. Reintenta antes de compartir."
          );
        }

        setEnlace(
          await activarEnlacePizarra(pizarraId)
        );

      } else if (accion === "revocar") {

        setEnlace(
          await revocarEnlacePizarra(pizarraId)
        );

        setMensaje("Enlace desactivado.");

      } else {

        setEnlace(
          await consultarEnlacePizarra(pizarraId)
        );
      }

    } catch (e) {

      setError(e.message);

    } finally {

      setOcupado(false);
    }
  }

  async function copiar() {

    try {

      await navigator.clipboard.writeText(url);

      setMensaje("Enlace copiado.");
      setError("");

    } catch {

      setError(
        "Selecciona el enlace y copialo manualmente."
      );
    }
  }

  return createPortal(
    <dialog
      ref={dialogo}
      className="pizarra-dialogo-compartir"
      aria-labelledby="titulo-compartir-pizarra"
      onCancel={e => {
        e.preventDefault();
        alCerrar();
      }}
    >

      <div className="pizarra-dialogo-cabecera">

        <h2 id="titulo-compartir-pizarra">
          Compartir pizarra
        </h2>

        <button
          type="button"
          aria-label="Cerrar"
          onClick={alCerrar}
        >
          X
        </button>

      </div>

      <h3>Colaboracion en tiempo real</h3>

      <p>
        Cualquier persona con el enlace puede editar esta pizarra contigo, sin iniciar sesion.
      </p>

      {ocupado && (
        <p role="status">Procesando...</p>
      )}

      {error && (
        <p
          role="alert"
          className="pizarra-compartir-error"
        >
          {error}
        </p>
      )}

      {mensaje && (
        <p role="status">{mensaje}</p>
      )}

      {enlace?.activo ? (

        <>

          <input
            aria-label="Enlace compartido"
            readOnly
            value={url}
            onFocus={e => e.target.select()}
          />

          <div className="pizarra-dialogo-acciones">

            <button
              type="button"
              className="pizarra-accion-compartir"
              disabled={ocupado}
              onClick={copiar}
            >
              Copiar enlace
            </button>

            <button
              type="button"
              disabled={ocupado}
              onClick={() => ejecutar("revocar")}
            >
              Finalizar colaboracion
            </button>

          </div>

        </>

      ) : enlace ? (

        <button
          type="button"
          className="pizarra-accion-compartir"
          disabled={ocupado}
          onClick={() => ejecutar("activar")}
        >
          Iniciar colaboracion
        </button>

      ) : !ocupado && (

        <button
          type="button"
          onClick={() => ejecutar("consultar")}
        >
          Reintentar
        </button>

      )}

      <p className="pizarra-compartir-aviso">
        Comparte el enlace para dibujar juntos.
      </p>

    </dialog>,
    document.body
  );
}