import {
  useEffect,
  useRef,
  useCallback
} from "react";

import {
  CaptureUpdateAction
} from "@excalidraw/excalidraw";

import {
  supabase
} from "../../../shared/services/client";

import {
  crearCapaCursores
} from "../colaboracion/patosync/cursoresVisuales.js";

export default function useCursoresPizarra(
  token, apiEditor, nombre, transporteDirecto
) {

  const identidad = useRef(crypto.randomUUID());
  const canal = useRef(null);
  const conectado = useRef(false);
  const ultimoEnvio = useRef(0);
  const ultimoBoton = useRef(null);

  useEffect(() => {

    if (!token) return;

    const participantes = new Map();

    const capaVisual = crearCapaCursores(
      apiEditor,
      participantes
    );

    const mostrar = capaVisual.mostrar;
    const conexion = supabase.channel(
      `pizarra-cursores:${token}`,
      {
        config: {
          private: true,
          broadcast: {
            self: false,
            ack: false
          }
        }
      }
    );

    canal.current = conexion;

    function enviarEscena(elementos, final = true) {

      if (
        !conectado.current ||
        !elementos.length ||
        elementos.length > 40
      ) return;

      const payload = {
        id: identidad.current,
        elementos,
        final
      };

      const bytes = new TextEncoder().encode(
        JSON.stringify(payload)
      ).length;

      if (bytes > 150000) return;

      void conexion.send({
        type: "broadcast",
        event: "escena-directa",
        payload
      }).catch(() => {});
    }

    if (transporteDirecto) {
      transporteDirecto.current.enviar = enviarEscena;
    }

    conexion.on(
      "broadcast",
      { event: "escena-directa" },
      ({ payload }) => {

        if (
          !payload ||
          payload.id === identidad.current
        ) return;

        transporteDirecto?.current.recibir?.(payload);
      }
    );

    conexion.on(
      "broadcast",
      { event: "cursor" },
      ({ payload: p }) => {

        if (
          !p ||
          typeof p.id !== "string" ||
          !/^[0-9a-f-]{36}$/i.test(p.id) ||
          p.id === identidad.current ||
          !Number.isFinite(p.x) ||
          !Number.isFinite(p.y) ||
          Math.abs(p.x) > 100000000 ||
          Math.abs(p.y) > 100000000
        ) return;

        if (
          !participantes.has(p.id) &&
          participantes.size >= 50
        ) return;

        participantes.set(p.id, {
          visual: participantes.get(p.id)?.visual || {
            x: p.x,
            y: p.y
          },
          recibido: Date.now(),
          cursor: {
            socketId: p.id,
            username: "Usuario " + p.id.slice(0, 4),
            pointer: {
              x: p.x,
              y: p.y,
              tool: "pointer"
            },
            button: p.button === "down"
              ? "down"
              : "up"
          }
        });

        mostrar();
      }
    );

    conexion.subscribe(estado => {

      conectado.current =
        estado === "SUBSCRIBED";
    });

    const limpieza = setInterval(() => {

      let cambio = false;

      for (const [id, datos] of participantes) {

        if (Date.now() - datos.recibido > 12000) {
          participantes.delete(id);
          cambio = true;
        }
      }

      if (cambio) mostrar();

    }, 3000);

    return () => {

      conectado.current = false;
      canal.current = null;

      clearInterval(limpieza);
      capaVisual.destruir();

      if (transporteDirecto) {

        transporteDirecto.current.enviar = null;
        transporteDirecto.current.cerrar?.();
      }

      apiEditor.current?.updateScene({
        collaborators: new Map(),
        captureUpdate: CaptureUpdateAction.NEVER
      });

      void supabase.removeChannel(conexion);
    };

  }, [token, apiEditor, transporteDirecto]);

  const alMoverCursor = useCallback(
    ({ pointer, button }) => {

      if (
        !canal.current ||
        !conectado.current ||
        !pointer
      ) return;

      const ahora = performance.now();

      const intervalo = button === "down" ? 200 : 67;

      const cambioBoton =
        ultimoBoton.current !== button;

      if (
        !cambioBoton &&
        ahora - ultimoEnvio.current < intervalo
      ) return;

      ultimoBoton.current = button;

      ultimoEnvio.current = ahora;

      void canal.current.send({
        type: "broadcast",
        event: "cursor",
        payload: {
          id: identidad.current,
          x: pointer.x,
          y: pointer.y,
          button
        }
      }).catch(() => {});

    }, []
  );

  return {
    alMoverCursor,

    // Desactivar el canvas adicional anterior.
    previsualizaciones: null
  };
}