import { createClient } from "npm:@supabase/supabase-js@2";

const BUCKET = "pizarras-imagenes";

const LIMITE_IMAGENES = 100;

const DURACION_ENLACES = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ID_ARCHIVO = /^[A-Za-z0-9_-]{1,128}$/;

const encabezados = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "Content-Type": "application/json"
};

function responder(estado: number, contenido: unknown) {

  return new Response(
    JSON.stringify(contenido),
    {
      status: estado,
      headers: encabezados
    }
  );
}

Deno.serve(async solicitud => {

  if (solicitud.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: encabezados
    });
  }

  if (solicitud.method !== "POST") {
    return responder(405, {
      error: "Metodo no permitido."
    });
  }

  try {

    // Subida de imagenes durante la colaboracion.

    if (
      solicitud.headers.get("content-type")
        ?.toLowerCase()
        .startsWith("multipart/form-data")
    ) {

      const limite = 5 * 1024 * 1024;

      const longitud = Number(
        solicitud.headers.get("content-length") || 0
      );

      if (longitud > 6 * 1024 * 1024) {
        return responder(413, {
          error: "Solicitud demasiado grande."
        });
      }

      const formulario = await solicitud.formData();

      const token = formulario.get("token");
      const archivoId = formulario.get("archivoId");
      const archivo = formulario.get("archivo");

      if (
        typeof token !== "string" ||
        !UUID.test(token) ||
        typeof archivoId !== "string" ||
        !ID_ARCHIVO.test(archivoId)
      ) {
        return responder(400, {
          error: "Solicitud invalida."
        });
      }

      if (
        !(archivo instanceof File) ||
        archivo.size === 0 ||
        archivo.size > limite
      ) {
        return responder(413, {
          error: "Imagen no valida."
        });
      }

      const formatos = [
        "image/png",
        "image/jpeg",
        "image/webp",
        "image/gif"
      ];

      if (!formatos.includes(archivo.type)) {
        return responder(415, {
          error: "Formato no permitido."
        });
      }

      // Comprobar la firma del archivo.

      const firma = new Uint8Array(
        await archivo.slice(0, 12).arrayBuffer()
      );

      const texto = new TextDecoder().decode(firma);

      const formatoValido =
        (
          archivo.type === "image/png" &&
          [137,80,78,71,13,10,26,10].every(
            (n, i) => firma[i] === n
          )
        ) ||
        (
          archivo.type === "image/jpeg" &&
          firma[0] === 255 &&
          firma[1] === 216 &&
          firma[2] === 255
        ) ||
        (
          archivo.type === "image/gif" &&
          /^GIF8[79]a/.test(texto)
        ) ||
        (
          archivo.type === "image/webp" &&
          texto.startsWith("RIFF") &&
          texto.slice(8, 12) === "WEBP"
        );

      if (!formatoValido) {
        return responder(415, {
          error: "Contenido de imagen no valido."
        });
      }

      const administrador = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false
          }
        }
      );

      const { data: pizarra, error } =
        await administrador.rpc(
          "leer_pizarra_compartida",
          { p_token: token }
        );

      if (error) throw error;

      if (!pizarra) {
        return responder(404, {
          error: "Colaboracion no disponible."
        });
      }

      const almacenamiento =
        administrador.storage.from(BUCKET);

      const prefijo =
        `${pizarra.owner_id}/${pizarra.id}`;

      const ruta = `${prefijo}/${archivoId}`;

      // Limite inicial de archivos por pizarra.

      const lista = await almacenamiento.list(
        prefijo,
        { limit: 101 }
      );

      if (lista.error) throw lista.error;

      const existentes = lista.data || [];

      if (
        existentes.length >= LIMITE_IMAGENES &&
        !existentes.some(x => x.name === archivoId)
      ) {
        return responder(413, {
          error: "Limite de imagenes alcanzado."
        });
      }

      const subida = await almacenamiento.upload(
        ruta,
        archivo,
        {
          contentType: archivo.type,
          upsert: false,
          cacheControl: "3600"
        }
      );

      if (subida.error) {

        // Aceptar una imagen previamente almacenada
        // solamente si su contenido es identico.

        const existente =
          await almacenamiento.download(ruta);

        if (
          existente.error ||
          !existente.data ||
          existente.data.size !== archivo.size ||
          existente.data.type !== archivo.type
        ) {
          throw subida.error;
        }

        const a = new Uint8Array(
          await archivo.arrayBuffer()
        );

        const b = new Uint8Array(
          await existente.data.arrayBuffer()
        );

        if (!a.every((n, i) => n === b[i])) {
          return responder(409, {
            error: "Identificador de imagen en conflicto."
          });
        }
      }

      return responder(200, {
        guardada: true,
        archivoId
      });
    }


    const longitud = Number(
      solicitud.headers.get("content-length") || 0
    );

    if (longitud > 1024) {
      return responder(413, {
        error: "Solicitud demasiado grande."
      });
    }

    const contenido = await solicitud.text();

    if (contenido.length > 1024) {
      return responder(413, {
        error: "Solicitud demasiado grande."
      });
    }

    let datos;

    try {
      datos = JSON.parse(contenido);
    } catch {
      return responder(400, {
        error: "Solicitud invalida."
      });
    }

    const token = datos?.token;

    if (
      typeof token !== "string" ||
      !UUID.test(token)
    ) {
      return responder(400, {
        error: "Enlace invalido."
      });
    }

    const administrador = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      }
    );

    const {
      data: pizarra,
      error
    } = await administrador.rpc(
      "leer_pizarra_compartida",
      {
        p_token: token
      }
    );

    if (error) throw error;

    if (!pizarra) {
      return responder(404, {
        error: "Pizarra no disponible."
      });
    }

    if (
      !UUID.test(pizarra.id) ||
      !UUID.test(pizarra.owner_id) ||
      !Array.isArray(pizarra.elementos)
    ) {
      throw new Error("Contenido almacenado invalido.");
    }

    const archivos = new Set<string>();

    for (const elemento of pizarra.elementos) {

      if (
        elemento.isDeleted ||
        elemento.type !== "image"
      ) {
        continue;
      }

      if (
        typeof elemento.fileId !== "string" ||
        !ID_ARCHIVO.test(elemento.fileId)
      ) {
        throw new Error(
          "Identificador de imagen invalido."
        );
      }

      archivos.add(elemento.fileId);
    }

    if (archivos.size > LIMITE_IMAGENES) {

      return responder(413, {
        error: "La pizarra contiene demasiadas imagenes."
      });
    }

    const imagenes: {
      id: string;
      url: string;
    }[] = [];

    if (archivos.size) {

      const prefijo =
        `${pizarra.owner_id}/${pizarra.id}/`;

      const rutas = [...archivos].map(
        id => prefijo + id
      );

      const {
        data: enlaces,
        error: errorImagenes
      } = await administrador.storage
        .from(BUCKET)
        .createSignedUrls(
          rutas,
          DURACION_ENLACES
        );

      if (errorImagenes) throw errorImagenes;

      for (const enlace of enlaces || []) {

        if (
          enlace.error ||
          !enlace.signedUrl ||
          !enlace.path?.startsWith(prefijo)
        ) {
          throw new Error(
            "No se pudo recuperar una imagen."
          );
        }

        const id = enlace.path.slice(
          prefijo.length
        );

        if (!archivos.has(id)) {
          throw new Error(
            "Referencia de imagen invalida."
          );
        }

        imagenes.push({
          id,
          url: enlace.signedUrl
        });
      }

      if (
        new Set(imagenes.map(imagen => imagen.id)).size
        !== archivos.size
      ) {
        throw new Error(
          "No se recuperaron todas las imagenes."
        );
      }
    }

    return responder(200, {
      pizarra: {
        titulo: pizarra.titulo,
        elementos: pizarra.elementos,
        estado: pizarra.estado,
        version: pizarra.version,
        actualizado_en: pizarra.updated_at
      },
      imagenes
    });

  } catch (error) {

    console.error(
      "Error al consultar pizarra compartida:",
      error instanceof Error
        ? error.name
        : "Error de servicio"
    );

    return responder(500, {
      error: "No se pudo recuperar la pizarra."
    });
  }
});