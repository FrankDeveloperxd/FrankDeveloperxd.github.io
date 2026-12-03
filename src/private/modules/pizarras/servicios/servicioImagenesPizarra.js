import { supabase } from "../../../shared/services/client";

const BUCKET = "pizarras-imagenes";

const LIMITE_BYTES = 5 * 1024 * 1024;

const FORMATOS = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif"
]);

function validarIdArchivo(id) {
  if (
    typeof id !== "string" ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(id)
  ) {
    throw new Error("Identificador de imagen invalido.");
  }
}

function obtenerRuta(usuarioId, pizarraId, archivoId) {
  validarIdArchivo(archivoId);

  return `${usuarioId}/${pizarraId}/${archivoId}`;
}

export function obtenerIdsImagenes(elementos = []) {
  const ids = new Set();

  for (const elemento of elementos) {
    if (
      elemento.isDeleted ||
      elemento.type !== "image"
    ) {
      continue;
    }

    validarIdArchivo(elemento.fileId);

    ids.add(elemento.fileId);
  }

  return [...ids];
}

export function convertirABlob(archivo) {
  if (!archivo?.dataURL) {
    throw new Error("No se encontraron los datos de la imagen.");
  }

  if (!FORMATOS.has(archivo.mimeType)) {
    throw new Error("Formato de imagen no permitido.");
  }

  const coincidencia = archivo.dataURL.match(
    /^data:([^;,]+);base64,([A-Za-z0-9+/=\r\n]+)$/
  );

  if (
    !coincidencia ||
    coincidencia[1] !== archivo.mimeType
  ) {
    throw new Error("Los datos de la imagen no son validos.");
  }

  const base64 = coincidencia[2].replace(/\s/g, "");

  if (
    base64.length >
    Math.ceil(LIMITE_BYTES / 3) * 4
  ) {
    throw new Error("La imagen supera el limite de 5 MiB.");
  }

  const binario = atob(base64);

  if (
    binario.length === 0 ||
    binario.length > LIMITE_BYTES
  ) {
    throw new Error("El tamano de la imagen no es valido.");
  }

  const bytes = new Uint8Array(binario.length);

  for (let i = 0; i < binario.length; i++) {
    bytes[i] = binario.charCodeAt(i);
  }

  return new Blob([bytes], {
    type: archivo.mimeType
  });
}

function convertirADataURL(blob) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();

    lector.onload = () => resolve(lector.result);

    lector.onerror = () => reject(
      new Error("No se pudo leer la imagen.")
    );

    lector.onabort = () => reject(
      new Error("Se interrumpio la lectura de la imagen.")
    );

    lector.readAsDataURL(blob);
  });
}

async function archivosIguales(a, b) {
  if (
    !a ||
    !b ||
    a.size !== b.size ||
    a.type !== b.type
  ) {
    return false;
  }

  const primero = new Uint8Array(await a.arrayBuffer());
  const segundo = new Uint8Array(await b.arrayBuffer());

  return primero.every(
    (valor, indice) => valor === segundo[indice]
  );
}

// Guardar archivos antes de persistir la escena.

export async function guardarImagenesPizarra(
  usuarioId,
  pizarraId,
  elementos,
  archivos,
  guardadas
) {
  const ids = obtenerIdsImagenes(elementos);

  const almacenamiento = supabase.storage.from(BUCKET);

  for (const id of ids) {

    if (guardadas.has(id)) continue;

    const archivo = archivos?.[id];

    if (!archivo || archivo.id !== id) {
      throw new Error(
        "Todavia no estan disponibles los datos de una imagen."
      );
    }

    const blob = convertirABlob(archivo);

    const ruta = obtenerRuta(
      usuarioId,
      pizarraId,
      id
    );

    const { error } = await almacenamiento.upload(
      ruta,
      blob,
      {
        contentType: blob.type,
        upsert: false,
        cacheControl: "3600"
      }
    );

    if (error) {

      // Una subida anterior pudo completarse antes
      // de que se guardara la escena.

      const existente = await almacenamiento.download(ruta);

      if (
        existente.error ||
        !(await archivosIguales(blob, existente.data))
      ) {
        throw new Error(
          "No se pudo guardar la imagen: " + error.message
        );
      }
    }

    guardadas.add(id);
  }
}

// Recuperar los archivos referenciados en la escena.

export async function cargarImagenesPizarra(
  usuarioId,
  pizarraId,
  elementos
) {
  const ids = obtenerIdsImagenes(elementos);

  if (!ids.length) return {};

  const almacenamiento = supabase.storage.from(BUCKET);
  const archivos = Object.create(null);

  // Limitar las descargas simultaneas.

  const concurrencia = 4;

  for (let i = 0; i < ids.length; i += concurrencia) {

    const lote = ids.slice(i, i + concurrencia);

    await Promise.all(lote.map(async id => {

      const ruta = obtenerRuta(
        usuarioId,
        pizarraId,
        id
      );

      const { data, error } =
        await almacenamiento.download(ruta);

      if (error || !data) {
        throw new Error(
          "No se pudo recuperar una imagen de la pizarra."
        );
      }

      if (
        !FORMATOS.has(data.type) ||
        data.size === 0 ||
        data.size > LIMITE_BYTES
      ) {
        throw new Error(
          "Se encontro una imagen almacenada no valida."
        );
      }

      archivos[id] = {
        id,
        mimeType: data.type,
        dataURL: await convertirADataURL(data),
        created: Date.now(),
        lastRetrieved: Date.now()
      };
    }));
  }

  return archivos;
}