import React, {
  useEffect,
  useState,
  lazy,
  Suspense
} from "react";

import {
  abrirPizarra,
  obtenerPizarraGeneral
} from "./servicios/servicioPizarras.js";

import {
  cargarImagenesPizarra
} from "./servicios/servicioImagenesPizarra.js";

import "./Pizarras.css";

const DocumentoPizarra = lazy(
  () => import("./editor/DocumentoPizarra.jsx")
);

function EsqueletoPizarra() {
  return (
    <section
      className="pizarras-modulo pizarras-esqueleto"
      role="status"
      aria-label="Cargando pizarra"
      aria-busy="true"
    >
      <div className="pizarras-cabecera" aria-hidden="true">
        <div className="pizarras-identidad">
          <span className="pizarras-icono ps-shimmer"/>
          <div className="pizarras-esqueleto-titulo">
            <span className="ps-shimmer"/>
            <strong className="ps-shimmer"/>
          </div>
        </div>
      </div>

      <div className="pizarras-lienzo" aria-hidden="true">
        <div className="pizarras-esqueleto-barra">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className="ps-shimmer"/>
          ))}
        </div>

        <div className="pizarras-esqueleto-menu ps-shimmer"/>
        <div className="pizarras-esqueleto-biblioteca ps-shimmer"/>
        <div className="pizarras-esqueleto-zoom ps-shimmer"/>
      </div>
    </section>
  );
}

export default function Pizarras({
  user,
  proyectoId = null,
  pizarraId = null
}) {

  const [documento, setDocumento] = useState(null);
  const [error, setError] = useState("");
  const [intento, setIntento] = useState(0);

  useEffect(() => {

    let activo = true;

    setDocumento(null);
    setError("");

    async function cargar() {

      try {

        let datos;

        if (proyectoId) {

          if (!pizarraId) {
            throw new Error("No se selecciono una pizarra.");
          }

          datos = await abrirPizarra(
            user.id,
            pizarraId
          );

        } else {

          datos = await obtenerPizarraGeneral(user.id);
        }

        if (datos.project_id !== proyectoId) {
          throw new Error(
            "La pizarra pertenece a otro espacio."
          );
        }

        if (!activo) return;

        const archivos = await cargarImagenesPizarra(
          user.id,
          datos.id,
          datos.elementos || []
        );

        if (activo) {
          setDocumento({
            ...datos,
            archivos
          });
        }

      } catch (error) {

        if (activo) setError(error.message);
      }
    }

    void cargar();

    return () => {
      activo = false;
    };

  }, [user.id, proyectoId, pizarraId, intento]);

  if (error) {
    return (
      <div className="ps-empty" role="alert">
        <p>{error}</p>

        <button
          type="button"
          className="ps-add"
          onClick={() => setIntento(valor => valor + 1)}
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (!documento) {
    return (
      <EsqueletoPizarra/>
    );
  }

  return (
    <Suspense fallback={
      <EsqueletoPizarra/>
    }>
      <DocumentoPizarra
        key={user.id + ":" + documento.id}
        usuarioId={user.id}
        pizarra={documento}
        tituloVisible={
          proyectoId
            ? documento.titulo
            : "Pizarra general"
        }
      />
    </Suspense>
  );
}
