import {
  useState,
  useRef,
  useEffect,
  useCallback
} from "react";

import {
  guardarPizarra,
  prepararContenido
} from "../servicios/servicioPizarras.js";

import {
  notifyWorkspace
} from "../../../shared/notifications/WorkspaceToasts.jsx";

export default function useAutoguardado(usuarioId, pizarra) {

  const [estado, setEstado] = useState("Guardado");
  const [error, setError] = useState("");

  const version = useRef(pizarra.version);
  const guardado = useRef(JSON.stringify(
    prepararContenido(pizarra.elementos, pizarra.estado)
  ));

  const pendiente = useRef(null);
  const temporizador = useRef(null);
  const enCurso = useRef(null);
  const montado = useRef(true);
  const descartado = useRef(false);

  function informar(texto, mensaje = "") {
    if (!montado.current) return;

    setEstado(texto);
    setError(mensaje);
  }

  const tieneCambios = useCallback(() => {
    return Boolean(
      enCurso.current ||
      (
        pendiente.current &&
        (
          pendiente.current.error ||
          pendiente.current.firma !== guardado.current
        )
      )
    );
  }, []);

  const guardarAhora = useCallback(() => {

    clearTimeout(temporizador.current);

    if (descartado.current) {
      return Promise.resolve(true);
    }

    if (enCurso.current) {
      return enCurso.current;
    }

    const operacion = Promise.resolve().then(async () => {

      while (!descartado.current) {

        const actual = pendiente.current;

        if (!actual) {
          informar("Guardado");
          return true;
        }

        if (actual.error) {
          informar("Sin guardar", actual.error);
          return false;
        }

        if (actual.firma === guardado.current) {
          informar("Guardado");
          return true;
        }

        informar("Guardando...");

        try {
          const resultado = await guardarPizarra(
            usuarioId,
            pizarra.id,
            actual.contenido.elementos,
            actual.contenido.estado,
            version.current
          );

          version.current = resultado.version;
          guardado.current = actual.firma;

        } catch (error) {

          informar("Sin guardar", error.message);

          return false;
        }
      }

      return true;

    }).finally(() => {
      enCurso.current = null;
    });

    enCurso.current = operacion;

    return operacion;

  }, [usuarioId, pizarra.id]);

  const alCambiar = useCallback((elementos, appState) => {

    if (descartado.current) return;

    let contenido;

    try {
      contenido = prepararContenido(
        elementos,
        appState
      );

    } catch (error) {

      clearTimeout(temporizador.current);

      pendiente.current = {
        error: error.message
      };

      informar("Sin guardar", error.message);
      return;
    }

    const firma = JSON.stringify(contenido);

    if (pendiente.current?.firma === firma) {
      return;
    }

    pendiente.current = {
      firma,
      contenido: JSON.parse(firma)
    };

    clearTimeout(temporizador.current);

    if (
      firma === guardado.current &&
      !enCurso.current
    ) {
      informar("Guardado");
      return;
    }

    informar("Cambios pendientes");

    temporizador.current = setTimeout(() => {
      void guardarAhora();
    }, 2000);

  }, [guardarAhora]);

  const descartarCambios = useCallback(() => {
    descartado.current = true;
    clearTimeout(temporizador.current);
    pendiente.current = null;
  }, []);

  useEffect(() => {

    montado.current = true;

    function antesDeSalir(evento) {
      if (!tieneCambios()) return;

      evento.preventDefault();
      evento.returnValue = "";
    }

    // Evitar salir accidentalmente mediante
    // la navegacion habitual del Workspace.


    let navegacionEnCurso = false;

    function protegerNavegacion(evento) {

      if (!tieneCambios()) return;

      const destino = evento.target;

      if (!(destino instanceof Element)) return;

      const boton = destino.closest("button");

      const navegar = destino.closest(
        "#workspace-sidebar .private-sidebar-link," +
        "#workspace-sidebar .private-project-link," +
        "#workspace-sidebar .private-sidebar-logout," +
        ".workspace-pathbar button"
      );

      const salir = boton?.closest(".private-topbar") &&
        boton.textContent.trim() === "Salir";

      const control = navegar || (salir ? boton : null);

      if (!control) return;

      evento.preventDefault();
      evento.stopImmediatePropagation();

      if (navegacionEnCurso) return;

      navegacionEnCurso = true;

      void guardarAhora().then(correcto => {

        if (!correcto) {

          const descartar = window.confirm(
            "No se pudieron guardar los cambios. " +
            "Puedes cancelar y exportar tu dibujo. " +
            "¿Salir sin guardar los cambios pendientes?"
          );

          if (!descartar) return;

          descartado.current = true;
          pendiente.current = null;
          clearTimeout(temporizador.current);
        }

        if (control.isConnected) control.click();

      }).finally(() => {
        navegacionEnCurso = false;
      });
    }

    window.addEventListener(
      "beforeunload", antesDeSalir
    );

    document.addEventListener(
      "click", protegerNavegacion, true
    );

    return () => {

      montado.current = false;

      clearTimeout(temporizador.current);

      window.removeEventListener(
        "beforeunload", antesDeSalir
      );

      document.removeEventListener(
        "click", protegerNavegacion, true
      );

      if (
        !descartado.current &&
        tieneCambios()
      ) {
        void guardarAhora().then(correcto => {
          if (!correcto) {
            notifyWorkspace(
              "error",
              "No se pudo guardar la pizarra al salir."
            );
          }
        });
      }
    };

  }, [guardarAhora, tieneCambios]);

  return {
    estado,
    error,
    alCambiar,
    guardarAhora,
    descartarCambios
  };
}
