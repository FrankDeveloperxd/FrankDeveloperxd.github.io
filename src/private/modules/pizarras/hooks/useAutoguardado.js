import {
  useState,
  useRef,
  useEffect,
  useCallback
} from "react";

import {
  reconcileElements,
  restoreElements,
  CaptureUpdateAction
} from "@excalidraw/excalidraw";

import {
  prepararContenido
} from "../servicios/servicioPizarras.js";

import {
  obtenerIdsImagenes
} from "../servicios/servicioImagenesPizarra.js";

import {
  leerCambios,
  guardarCambios,
  descargarFaltantes,
  subirFaltantes,
  escucharCambios
} from "../servicios/servicioColaboracionPizarra.js";

import {
  notifyWorkspace
} from "../../../shared/notifications/WorkspaceToasts.jsx";

const copiar = valor => JSON.parse(JSON.stringify(valor));

function firmaElemento(e) {
  return JSON.stringify([
    e.id,
    e.version,
    e.versionNonce,
    e.index,
    e.isDeleted,
    e.fileId
  ]);
}

const firmasContenido = new WeakMap();

function firma(contenido) {

  if (firmasContenido.has(contenido)) {
    return firmasContenido.get(contenido);
  }

  const resultado = JSON.stringify([
    contenido.elementos.map(firmaElemento),
    Object.keys(contenido.estado).sort().map(
      k => [k, contenido.estado[k]]
    )
  ]);

  firmasContenido.set(contenido, resultado);

  return resultado;
}

function entradaIgual(anterior, elementos, estado) {

  if (
    !anterior ||
    anterior.length !== elementos.length * 7 + 4
  ) return false;

  let i = 0;

  for (const e of elementos) {

    if (
      anterior[i++] !== e.id ||
      anterior[i++] !== e.version ||
      anterior[i++] !== e.versionNonce ||
      anterior[i++] !== e.index ||
      anterior[i++] !== e.isDeleted ||
      anterior[i++] !== e.status ||
      anterior[i++] !== e.fileId
    ) return false;
  }

  return (
    anterior[i++] === estado.viewBackgroundColor &&
    anterior[i++] === estado.gridSize &&
    anterior[i++] === estado.gridStep &&
    anterior[i++] === estado.gridModeEnabled
  );
}

function capturarEntrada(elementos, estado) {

  const resultado = [];

  for (const e of elementos) {
    resultado.push(
      e.id,
      e.version,
      e.versionNonce,
      e.index,
      e.isDeleted,
      e.status,
      e.fileId
    );
  }

  resultado.push(
    estado.viewBackgroundColor,
    estado.gridSize,
    estado.gridStep,
    estado.gridModeEnabled
  );

  return resultado;
}

async function medirOperacion(nombre, ejecutar) {

  const inicio = performance.now();

  try {
    return await ejecutar();
  } finally {

    try {
      if (sessionStorage.getItem("diagnostico-pizarra") === "1") {
        console.info(
          "[Pizarra] " + nombre + ": " +
          Math.round(performance.now() - inicio) + " ms"
        );
      }
    } catch {}
  }
}

function contenidoSeguro(elementos, estado) {
  return copiar(prepararContenido(elementos, estado));
}

function tieneDiferencias(m) {
  return firma(m.local) !== firma(m.base);
}

function reconstruirRemoto(m, aviso) {

  if (
    !aviso ||
    aviso.requiere_lectura ||
    String(aviso.version_anterior) !== String(m.version) ||
    !Array.isArray(aviso.elementos) ||
    !Array.isArray(aviso.orden) ||
    !aviso.estado ||
    typeof aviso.estado !== "object" ||
    Array.isArray(aviso.estado)
  ) return null;

  const elementos = new Map(
    m.base.elementos.map(e => [e.id, e])
  );

  for (const elemento of aviso.elementos) {

    if (!elemento || typeof elemento.id !== "string") {
      return null;
    }

    elementos.set(elemento.id, elemento);
  }

  const resultado = [];
  const utilizados = new Set();

  for (const id of aviso.orden) {

    if (!elementos.has(id) || utilizados.has(id)) {
      return null;
    }

    utilizados.add(id);
    resultado.push(elementos.get(id));
  }

  return {
    version: aviso.version,
    elementos: resultado,
    estado: aviso.estado
  };
}

const TIPOS_DIRECTOS = new Set([
  "freedraw",
  "rectangle",
  "ellipse",
  "diamond",
  "line",
  "arrow",
  "text"
]);

function admiteEnvioDirecto(e) {

  return Boolean(
    e &&
    TIPOS_DIRECTOS.has(e.type) &&
    typeof e.id === "string" &&
    /^[A-Za-z0-9_-]{1,128}$/.test(e.id) &&
    Number.isSafeInteger(e.version) &&
    Number.isSafeInteger(e.versionNonce) &&
    typeof e.isDeleted === "boolean" &&
    Array.isArray(e.groupIds) &&
    !e.groupIds.length &&
    !e.boundElements?.length &&
    !e.containerId &&
    !e.frameId &&
    !e.startBinding &&
    !e.endBinding &&
    [
      e.x, e.y, e.width,
      e.height, e.angle
    ].every(n =>
      Number.isFinite(n) &&
      Math.abs(n) <= 100000000
    ) &&
    (
      !e.points ||
      (
        Array.isArray(e.points) &&
        e.points.length <= 10000 &&
        e.points.every(p =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every(n =>
            Number.isFinite(n) &&
            Math.abs(n) <= 100000000
          )
        )
      )
    ) &&
    (
      e.type !== "text" ||
      (
        typeof e.text === "string" &&
        e.text.length <= 10000
      )
    )
  );
}

function cubreVersion(a, b) {

  return Boolean(a && (
    a.version > b.version ||
    (
      a.version === b.version &&
      a.versionNonce <= b.versionNonce
    )
  ));
}

export default function useAutoguardado(
  usuarioId, pizarra, token = null
) {

  const [estado, setEstado] = useState("Guardado");
  const [error, setError] = useState("");
  const [revocado, setRevocado] = useState(false);

  const apiEditor = useRef(null);

  const transporteDirecto = useRef({
    enviar: null,
    recibir: null,
    cerrar: null
  });
  const memoria = useRef(null);

  if (!memoria.current) {

    const inicial = contenidoSeguro(
      pizarra.elementos || [],
      pizarra.estado || {}
    );

    memoria.current = {
      base: inicial,
      local: copiar(inicial),
      version: pizarra.version,

      archivos: {
        ...(pizarra.archivos || {})
      },

      conocidas: new Set(
        Object.keys(pizarra.archivos || {})
      ),

      operacion: null,
      temporizador: null,
      necesitaLeer: false,
      aviso: null,
      directos: new Map(),
      visiblesDirectos: new Set(),
      vistaPendiente: false,
      cuadroDirecto: 0,
      ultimoDirecto: 0,
      lecturaCompleta: false,
      aplicando: false,
      enEdicion: false,
      listo: false,
      montado: true,
      descartado: false,
      revocado: false,
      errorLocal: "",
      ultimaFirmaEntrada: null,
      fallo: false
    };
  }

  function pintarDirectos(m, confirmado = false) {

    const api = apiEditor.current;

    if (
      !api ||
      !m.listo ||
      !m.montado ||
      m.enEdicion
    ) return;

    m.vistaPendiente = false;

    const base = new Map(
      m.base.elementos.map(e => [e.id, e])
    );

    const locales = new Map(
      m.local.elementos.map(e => [e.id, e])
    );

    const seleccion =
      api.getAppState().selectedElementIds || {};

    const candidatos = [];

    for (const [id, datos] of m.directos) {

      const e = datos.elemento;

      if (
        Date.now() > datos.vence ||
        cubreVersion(base.get(id), e)
      ) {
        m.directos.delete(id);
        continue;
      }

      const local = locales.get(id);
      const anterior = base.get(id);

      // Proteger cambios propios aun no guardados.

      if (
        seleccion[id] ||
        (
          local &&
          (
            !anterior ||
            firmaElemento(local) !==
              firmaElemento(anterior)
          )
        )
      ) continue;

      candidatos.push({
        ...e,
        locked: true,
        link: null
      });
    }

    if (
      !confirmado &&
      !candidatos.length &&
      !m.visiblesDirectos.size
    ) return;

    let elementos = null;

    let visibles = new Set();

    if (candidatos.length) {

      try {

        const ids = new Set(
          candidatos.map(e => e.id)
        );

        const combinados = reconcileElements(
          copiar(m.local.elementos),
          copiar(candidatos),
          {}
        );

        // Evitar alteraciones del orden de otros
        // elementos por una vista provisional.

        const seguro = combinados.every(e => {

          if (ids.has(e.id)) return true;

          const original = locales.get(e.id);

          return original &&
            firmaElemento(original) ===
              firmaElemento(e);
        });

        if (seguro) {

          elementos = combinados;
          visibles = ids;
        }

      } catch {
        // Si no se puede mostrar provisionalmente,
        // conservar la escena confirmada.
      }
    }

    const aplicando = m.aplicando;

    m.aplicando = true;
    m.visiblesDirectos = visibles;

    try {

      api.updateScene({
        elements: elementos ?? copiar(m.local.elementos),

        ...(confirmado
          ? { appState: m.local.estado }
          : {}),

        captureUpdate: CaptureUpdateAction.NEVER
      });

    } finally {

      m.aplicando = aplicando;
    }
  }

  function programarVistaDirecta(m) {

    m.vistaPendiente = true;

    if (
      m.cuadroDirecto ||
      m.enEdicion ||
      !m.montado
    ) return;

    m.cuadroDirecto = requestAnimationFrame(() => {

      m.cuadroDirecto = 0;

      pintarDirectos(m);
    });
  }

  function excluirDirectos(m, elementos) {

    if (!m.visiblesDirectos.size) return elementos;

    const originales = new Map(
      m.local.elementos.map(e => [e.id, e])
    );

    const resultado = [];
    const utilizados = new Set();

    for (const elemento of elementos) {

      if (m.visiblesDirectos.has(elemento.id)) {

        const original = originales.get(elemento.id);

        if (original) resultado.push(original);

      } else {

        resultado.push(elemento);
      }

      utilizados.add(elemento.id);
    }

    for (const id of m.visiblesDirectos) {

      if (
        !utilizados.has(id) &&
        originales.has(id)
      ) {
        resultado.push(originales.get(id));
      }
    }

    return resultado;
  }

  transporteDirecto.current.recibir = payload => {

    const m = memoria.current;

    if (
      m.revocado ||
      m.descartado ||
      !Array.isArray(payload?.elementos) ||
      payload.elementos.length > 40 ||
      typeof payload.id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(payload.id)
    ) return;

    for (const original of payload.elementos) {

      if (!admiteEnvioDirecto(original)) continue;

      if (
        !m.directos.has(original.id) &&
        m.directos.size >= 150
      ) continue;

      const anterior =
        m.directos.get(original.id);

      if (
        anterior &&
        anterior.elemento.version > original.version
      ) continue;

      try {

        const [elemento] = restoreElements(
          [{
            ...original,
            link: null,
            customData: undefined
          }],
          null
        );

        if (!elemento) continue;

        m.directos.set(elemento.id, {
          elemento,
          vence: Date.now() +
            (payload.final ? 8000 : 2500)
        });

      } catch {}
    }

    programarVistaDirecta(m);
  };

  transporteDirecto.current.cerrar = () => {

    const m = memoria.current;

    m.directos.clear();

    programarVistaDirecta(m);
  };

  function informar(texto, mensaje = "") {
    if (!memoria.current.montado) return;
    setEstado(texto);
    setError(mensaje);
  }

  const alIniciar = useCallback(api => {
    apiEditor.current = api;
  }, []);

  const tieneCambios = useCallback(() => {
    const m = memoria.current;

    return !m.descartado && Boolean(
      m.errorLocal ||
      m.enEdicion ||
      tieneDiferencias(m)
    );
  }, []);

  async function recibirRemoto(m) {

    const aviso = m.aviso;
    const forzarLectura = m.lecturaCompleta;

    m.aviso = null;
    m.lecturaCompleta = false;

    const versionNueva =
      aviso &&
      Number(aviso.version) > Number(m.version);

    let remoto = null;

    if (!forzarLectura && versionNueva) {

      remoto = reconstruirRemoto(m, aviso);

      if (remoto) {
        try {
          if (
            sessionStorage.getItem(
              "diagnostico-pizarra"
            ) === "1"
          ) {
            console.info(
              "[Pizarra] JSON directo:",
              aviso.elementos.length,
              "elementos"
            );
          }
        } catch {}
      }
    }

    // Consultar solamente cuando no se pueda
    // reconstruir la version recibida.

    if (
      forzarLectura ||
      (versionNueva && !remoto)
    ) {
      remoto = await medirOperacion(
        "Lectura de recuperacion",
        () => leerCambios(
          usuarioId,
          pizarra.id,
          token,
          m.version
        )
      );
    }

    if (!remoto) return true;

    if (m.enEdicion || m.errorLocal) {
      m.necesitaLeer = true;
      m.lecturaCompleta = true;
      return false;
    }

    const nuevos = await descargarFaltantes(
      usuarioId,
      pizarra.id,
      token,
      remoto.elementos,
      m.archivos
    );

    if (m.enEdicion || m.errorLocal) {
      m.necesitaLeer = true;
      m.lecturaCompleta = true;
      return false;
    }

    const contenidoRemoto = contenidoSeguro(
      remoto.elementos,
      remoto.estado
    );

    const basePorId = new Map(
      m.base.elementos.map(e => [
        e.id, firmaElemento(e)
      ])
    );

    const cambiosLocales = m.local.elementos.filter(e =>
      basePorId.get(e.id) !== firmaElemento(e)
    );

    const elementos = reconcileElements(
      copiar(cambiosLocales),
      copiar(contenidoRemoto.elementos),
      {}
    );

    const configuracion = {
      ...contenidoRemoto.estado
    };

    for (const campo of Object.keys(m.local.estado)) {
      if (
        m.local.estado[campo] !== m.base.estado[campo]
      ) {
        configuracion[campo] = m.local.estado[campo];
      }
    }

    Object.assign(m.archivos, nuevos);

    for (const id of obtenerIdsImagenes(
      contenidoRemoto.elementos
    )) {
      m.conocidas.add(id);
    }

    m.base = contenidoRemoto;
    m.version = remoto.version;

    m.local = contenidoSeguro(
      elementos,
      configuracion
    );

    if (m.montado && apiEditor.current) {

      m.aplicando = true;

      try {

        if (Object.keys(nuevos).length) {
          apiEditor.current.addFiles(
            Object.values(nuevos)
          );
        }

        pintarDirectos(m, true);

      } finally {
        m.aplicando = false;
      }
    }

    return true;
  }

  const guardarAhora = useCallback(() => {

    const m = memoria.current;

    clearTimeout(m.temporizador);
    m.temporizador = null;

    if (m.operacion) return m.operacion;
    if (m.descartado) return Promise.resolve(true);
    if (m.revocado) return Promise.resolve(false);

    m.operacion = Promise.resolve().then(async () => {

      for (let intento = 0; intento < 8; intento++) {

        if (m.descartado) return true;

        if (
          m.revocado ||
          m.enEdicion ||
          m.errorLocal ||
          !m.listo
        ) {
          return false;
        }

        if (m.necesitaLeer) {

          m.necesitaLeer = false;

          try {
            if (!(await recibirRemoto(m))) return false;
          } catch (e) {
            m.necesitaLeer = true;
            m.lecturaCompleta = true;
            throw e;
          }
        }

        if (m.enEdicion || m.errorLocal) return false;

        if (!tieneDiferencias(m)) {
          m.fallo = false;
          informar("Guardado");
          return true;
        }

        const actual = copiar(m.local);

        informar("Guardando...");

        try {

          await subirFaltantes(
            usuarioId,
            pizarra.id,
            token,
            actual.elementos,
            m.archivos,
            m.conocidas
          );

          const resultado = await medirOperacion("Guardado", () => guardarCambios(
            usuarioId,
            pizarra.id,
            token,
            actual,
            m.version
          ));

          m.version = resultado.version;
          m.base = actual;
          m.fallo = false;

        } catch (e) {

          if (e.codigo === "CONFLICTO_VERSION") {
            m.necesitaLeer = true;
            m.lecturaCompleta = true;
            continue;
          }

          throw e;
        }
      }

      return !tieneDiferencias(m);

    }).catch(e => {

      if (e.codigo === "ENLACE_REVOCADO") {

        m.revocado = true;

        if (m.montado) setRevocado(true);

        informar(
          "Colaboracion finalizada",
          e.message
        );

      } else {

        m.fallo = true;

        informar(
          "Sin guardar",
          e.message
        );
      }

      return false;

    }).finally(() => {

      m.operacion = null;

      if (
        m.montado &&
        m.listo &&
        !m.descartado &&
        !m.revocado &&
        !m.enEdicion &&
        !m.errorLocal &&
        (
          m.necesitaLeer ||
          tieneDiferencias(m)
        )
      ) {
        m.temporizador = setTimeout(
          () => void guardarAhora(),
          m.fallo ? 2500 : 80
        );
      }
    });

    return m.operacion;

  }, [usuarioId, pizarra.id, token]);

  const programar = useCallback(() => {

    const m = memoria.current;

    if (
      m.operacion ||
      m.temporizador ||
      m.enEdicion ||
      !m.listo ||
      m.errorLocal ||
      m.revocado ||
      m.descartado
    ) return;

    m.temporizador = setTimeout(
      () => void guardarAhora(),
      m.fallo ? 2500 : 80
    );

  }, [guardarAhora]);

  const alCambiar = useCallback((
    elementos, appState, files = {}
  ) => {

    const m = memoria.current;

    if (
      m.aplicando ||
      m.descartado ||
      m.revocado ||
      appState.isLoading
    ) return;

    m.listo = true;

    m.enEdicion = Boolean(
      appState.cursorButton === "down" ||
      appState.newElement ||
      appState.editingTextElement ||
      appState.resizingElement ||
      appState.multiElement ||
      appState.pendingImageElementId ||
      appState.isCropping
    );

    Object.assign(m.archivos, files);

    if (m.enEdicion) {

      const nuevo = appState.newElement;
      const ahora = performance.now();

      if (
        nuevo?.type === "freedraw" &&
        ahora - m.ultimoDirecto >= 60
      ) {

        const elemento =
          elementos.find(e => e.id === nuevo.id) ||
          nuevo;

        if (
          admiteEnvioDirecto(elemento) &&
          !m.local.elementos.some(
            e => e.id === elemento.id
          )
        ) {

          m.ultimoDirecto = ahora;

          transporteDirecto.current.enviar?.(
            [copiar(elemento)],
            false
          );
        }
      }

      return;
    }

    elementos = excluirDirectos(m, elementos);

    if (m.vistaPendiente) {
      programarVistaDirecta(m);
    }

    if (
      !m.errorLocal &&
      entradaIgual(
        m.ultimaFirmaEntrada,
        elementos,
        appState
      )
    ) {
      if (m.necesitaLeer) programar();
      return;
    }

    try {

      const ids = new Set(
        elementos.map(e => e.id)
      );

      const eliminados = m.base.elementos.filter(e =>
        e.isDeleted && !ids.has(e.id)
      );

      const nuevo = contenidoSeguro(
        [...elementos, ...eliminados],
        appState
      );

      for (const id of obtenerIdsImagenes(
        nuevo.elementos
      )) {
        if (
          !m.conocidas.has(id) &&
          !m.archivos[id]?.dataURL
        ) {
          throw new Error(
            "Esperando los datos de una imagen."
          );
        }
      }

      m.errorLocal = "";
      const anteriores = new Map(
        m.local.elementos.map(e => [
          e.id, firmaElemento(e)
        ])
      );

      const cambiosDirectos = nuevo.elementos.filter(e =>
        admiteEnvioDirecto(e) &&
        anteriores.get(e.id) !== firmaElemento(e)
      );

      m.local = nuevo;

      if (cambiosDirectos.length) {

        transporteDirecto.current.enviar?.(
          cambiosDirectos,
          true
        );
      }
      m.ultimaFirmaEntrada = capturarEntrada(
        elementos,
        appState
      );

      if (tieneDiferencias(m)) {
        informar("Cambios pendientes");
        programar();
      } else if (m.necesitaLeer) {
        programar();
      } else if (!m.operacion) {
        informar("Guardado");
      }

    } catch (e) {

      m.errorLocal = e.message;

      informar("Sin guardar", e.message);
    }

  }, [programar]);

  const descartarCambios = useCallback(() => {

    const m = memoria.current;

    m.descartado = true;

    clearTimeout(m.temporizador);
    m.temporizador = null;

  }, []);

  useEffect(() => {

    const m = memoria.current;

    m.montado = true;

    function solicitarLectura(evento) {

      if (m.revocado || m.descartado) return;

      const aviso = evento?.payload;

      if (aviso?.version != null) {

        if (
          Number(aviso.version) <= Number(m.version)
        ) return;

        if (
          !m.aviso ||
          Number(aviso.version) >=
          Number(m.aviso.version)
        ) {
          m.aviso = aviso;
        }

      } else {

        // Reconexiones, cambio de visibilidad
        // y comprobaciones periodicas.

        m.lecturaCompleta = true;
      }

      m.necesitaLeer = true;
      programar();
    }
    function finalizar() {

      if (!token) return;

      m.revocado = true;

      setRevocado(true);

      informar(
        "Colaboracion finalizada",
        "El propietario ha desactivado el enlace."
      );
    }

    const dejarDeEscuchar = escucharCambios(
      pizarra.id,
      token,
      solicitarLectura,
      finalizar
    );

    // Recuperar avisos perdidos o reconexiones.

    const intervalo = setInterval(
      solicitarLectura,
      15000
    );

    const limpiarDirectos = setInterval(() => {

      let cambio = false;

      for (const [id, datos] of m.directos) {

        if (Date.now() > datos.vence) {

          m.directos.delete(id);
          cambio = true;
        }
      }

      if (cambio) {

        programarVistaDirecta(m);

        m.necesitaLeer = true;
        m.lecturaCompleta = true;

        programar();
      }

    }, 1000);

    function antesDeSalir(evento) {
      if (!tieneCambios()) return;
      evento.preventDefault();
      evento.returnValue = "";
    }

    let navegacionEnCurso = false;

    function protegerNavegacion(evento) {

      if (!usuarioId || !tieneCambios()) return;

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
            "Hay cambios sin guardar. " +
            "Salir de todos modos?"
          );

          if (!descartar) return;

          descartarCambios();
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

    document.addEventListener(
      "visibilitychange", solicitarLectura
    );

    solicitarLectura();

    return () => {

      m.montado = false;

      dejarDeEscuchar();

      clearInterval(intervalo);
      clearInterval(limpiarDirectos);

      cancelAnimationFrame(m.cuadroDirecto);

      m.cuadroDirecto = 0;
      clearTimeout(m.temporizador);

      m.temporizador = null;

      window.removeEventListener(
        "beforeunload", antesDeSalir
      );

      document.removeEventListener(
        "click", protegerNavegacion, true
      );

      document.removeEventListener(
        "visibilitychange", solicitarLectura
      );

      if (
        !m.descartado &&
        !m.revocado &&
        tieneCambios()
      ) {

        void guardarAhora().then(correcto => {

          if (!correcto && usuarioId) {
            notifyWorkspace(
              "error",
              "No se pudo guardar la pizarra al salir."
            );
          }
        });
      }
    };

  }, [
    usuarioId,
    pizarra.id,
    token,
    guardarAhora,
    programar,
    tieneCambios,
    descartarCambios
  ]);

  return {
    estado,
    error,
    revocado,
    apiEditor,
    transporteDirecto,
    alIniciar,
    alCambiar,
    guardarAhora,
    descartarCambios
  };
}