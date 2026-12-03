import { supabase } from "../../../shared/services/client";

import {
  abrirPizarra,
  guardarPizarra
} from "./servicioPizarras.js";

import {
  guardarImagenesPizarra,
  cargarImagenesPizarra,
  obtenerIdsImagenes,
  convertirABlob
} from "./servicioImagenesPizarra.js";

import {
  obtenerPizarraCompartida
} from "./servicioCompartirPizarra.js";

const formatos = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif"
]);

function enlaceRevocado() {
  const error = new Error("La colaboracion ha finalizado.");
  error.codigo = "ENLACE_REVOCADO";
  return error;
}

export async function leerCambios(
  usuarioId, pizarraId, token, version
) {
  if (!token) {
    const datos = await abrirPizarra(usuarioId, pizarraId);

    return String(datos.version) === String(version)
      ? null
      : datos;
  }

  const { data, error } = await supabase.rpc(
    "leer_pizarra_colaborativa",
    {
      p_token: token,
      p_version: version
    }
  );

  if (error) throw new Error(error.message);
  if (!data) throw enlaceRevocado();

  return data.sin_cambios ? null : data;
}

export async function guardarCambios(
  usuarioId, pizarraId, token, contenido, version
) {
  if (!token) {
    return guardarPizarra(
      usuarioId,
      pizarraId,
      contenido.elementos,
      contenido.estado,
      version
    );
  }

  const { data, error } = await supabase.rpc(
    "guardar_pizarra_colaborativa",
    {
      p_token: token,
      p_version: version,
      p_elementos: contenido.elementos,
      p_estado: contenido.estado
    }
  );

  if (error) throw new Error(error.message);

  if (data?.revocado) throw enlaceRevocado();

  if (data?.conflicto) {
    const conflicto = new Error("Cambios simultaneos.");
    conflicto.codigo = "CONFLICTO_VERSION";
    throw conflicto;
  }

  if (data?.version == null) {
    throw new Error("No se confirmo el guardado.");
  }

  return data;
}

function aDataURL(blob) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();

    lector.onload = () => resolve(lector.result);

    lector.onerror = lector.onabort = () =>
      reject(new Error("No se pudo leer la imagen."));

    lector.readAsDataURL(blob);
  });
}

async function descargarCompartidas(
  datos, elementos, signal
) {
  const enlaces = new Map(
    (datos.imagenes || []).map(x => [x.id, x.url])
  );

  const ids = obtenerIdsImagenes(elementos);
  const archivos = Object.create(null);

  for (let i = 0; i < ids.length; i += 4) {

    await Promise.all(
      ids.slice(i, i + 4).map(async id => {
        const url = enlaces.get(id);

        if (!url || new URL(url).protocol !== "https:") {
          throw new Error("Imagen compartida no disponible.");
        }

        const respuesta = await fetch(url, {
          signal,
          credentials: "omit",
          referrerPolicy: "no-referrer"
        });

        if (!respuesta.ok) {
          throw new Error("No se pudo recuperar una imagen.");
        }

        const blob = await respuesta.blob();

        if (
          !formatos.has(blob.type) ||
          !blob.size ||
          blob.size > 5 * 1024 * 1024
        ) {
          throw new Error("Imagen no valida.");
        }

        archivos[id] = {
          id,
          mimeType: blob.type,
          dataURL: await aDataURL(blob),
          created: Date.now(),
          lastRetrieved: Date.now()
        };
      })
    );
  }

  return archivos;
}

export async function abrirComoInvitado(token, signal) {

  const datos = await obtenerPizarraCompartida(token);

  const archivos = await descargarCompartidas(
    datos,
    datos.pizarra.elementos,
    signal
  );

  return {
    ...datos.pizarra,
    id: token,
    archivos
  };
}

export async function descargarFaltantes(
  usuarioId, pizarraId, token, elementos, archivos
) {
  const faltantes = elementos.filter(e =>
    !e.isDeleted &&
    e.type === "image" &&
    !Object.hasOwn(archivos, e.fileId)
  );

  if (!faltantes.length) return {};

  if (!token) {
    return cargarImagenesPizarra(
      usuarioId, pizarraId, faltantes
    );
  }

  const datos = await obtenerPizarraCompartida(token);

  return descargarCompartidas(datos, faltantes);
}

export async function subirFaltantes(
  usuarioId, pizarraId, token,
  elementos, archivos, conocidas
) {
  if (!token) {
    return guardarImagenesPizarra(
      usuarioId, pizarraId,
      elementos, archivos, conocidas
    );
  }

  for (const id of obtenerIdsImagenes(elementos)) {

    if (conocidas.has(id)) continue;

    const archivo = archivos[id];

    if (!archivo || archivo.id !== id) {
      throw new Error("Faltan los datos de una imagen.");
    }

    const blob = convertirABlob(archivo);

    const formulario = new FormData();

    formulario.append("token", token);
    formulario.append("archivoId", id);
    formulario.append("archivo", blob, id);

    const { data, error } = await supabase.functions.invoke(
      "pizarras-compartidas",
      { body: formulario }
    );

    if (error || !data?.guardada) {
      throw new Error("No se pudo subir la imagen compartida.");
    }

    conocidas.add(id);
  }
}

export function escucharCambios(
  pizarraId, token, alCambiar, alRevocar
) {
  const tema = token
    ? `pizarra-colaborativa:${token}`
    : `pizarra-propietario:${pizarraId}`;

  const canal = supabase.channel(tema, {
    config: { private: true }
  });

  canal
    .on("broadcast", { event: "cambio" }, alCambiar)
    .on("broadcast", { event: "revocado" }, alRevocar)
    .subscribe(estado => {
      if (estado === "SUBSCRIBED") alCambiar();
    });

  return () => {
    void supabase.removeChannel(canal);
  };
}