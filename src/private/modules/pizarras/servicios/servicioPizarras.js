import { supabase } from "../../../shared/services/client";

import { obtenerIdsImagenes } from "./servicioImagenesPizarra.js";

const TABLA = "workspace_pizarras";

const CAMPOS_LISTA =
  "id,owner_id,project_id,titulo,version,created_at,updated_at";

function verificarUsuario(usuarioId) {
  if (!usuarioId) {
    throw new Error("No hay un usuario autenticado.");
  }
}

function validarTitulo(titulo) {
  const valor = String(titulo || "").trim();

  if (!valor || valor.length > 150) {
    throw new Error("Introduce un título válido.");
  }

  return valor;
}

function obtenerResultado(resultado) {
  if (resultado.error) {
    throw new Error(resultado.error.message);
  }

  return resultado.data;
}

// ==========================================
// LISTAR PIZARRAS
// ==========================================

export async function listarPizarras(
  usuarioId,
  proyectoId = null
) {
  verificarUsuario(usuarioId);

  let consulta = supabase
    .from(TABLA)
    .select(CAMPOS_LISTA)
    .eq("owner_id", usuarioId);

  consulta = proyectoId
    ? consulta.eq("project_id", proyectoId)
    : consulta.is("project_id", null);

  return obtenerResultado(
    await consulta.order("updated_at", {
      ascending: false
    })
  ) || [];
}

// ==========================================
// CREAR PIZARRA
// ==========================================

export async function crearPizarra(
  usuarioId,
  titulo,
  proyectoId = null
) {
  verificarUsuario(usuarioId);

  return obtenerResultado(
    await supabase
      .from(TABLA)
      .insert({
        owner_id: usuarioId,
        project_id: proyectoId,
        titulo: validarTitulo(titulo)
      })
      .select(CAMPOS_LISTA)
      .single()
  );
}

// ==========================================
// ABRIR PIZARRA
// ==========================================

export async function abrirPizarra(usuarioId, pizarraId) {
  verificarUsuario(usuarioId);

  return obtenerResultado(
    await supabase
      .from(TABLA)
      .select("*")
      .eq("id", pizarraId)
      .eq("owner_id", usuarioId)
      .single()
  );
}

// ==========================================
// RENOMBRAR PIZARRA
// ==========================================

export async function renombrarPizarra(
  usuarioId,
  pizarraId,
  titulo,
  version
) {
  verificarUsuario(usuarioId);

  const resultado = obtenerResultado(
    await supabase
      .from(TABLA)
      .update({
        titulo: validarTitulo(titulo)
      })
      .eq("id", pizarraId)
      .eq("owner_id", usuarioId)
      .eq("version", version)
      .select(CAMPOS_LISTA)
      .maybeSingle()
  );

  if (!resultado) {
    throw new Error(
      "La pizarra cambió o ya no está disponible."
    );
  }

  return resultado;
}

// ==========================================
// ELIMINAR PIZARRA
// ==========================================

export async function eliminarPizarra(
  usuarioId,
  pizarraId,
  version
) {
  verificarUsuario(usuarioId);

  const resultado = obtenerResultado(
    await supabase
      .from(TABLA)
      .delete()
      .eq("id", pizarraId)
      .eq("owner_id", usuarioId)
      .eq("version", version)
      .select("id")
      .maybeSingle()
  );

  if (!resultado) {
    throw new Error(
      "La pizarra cambió o ya no está disponible."
    );
  }

  return resultado;
}

// ==========================================
// PREPARAR CONTENIDO EDITABLE
// ==========================================

export function prepararContenido(elementos, estado) {

  const activos = elementos.filter(
    elemento =>
      !(
        elemento.type === "image" &&
        elemento.id === estado?.pendingImageElementId
      )
  );

  // Mantener bloqueado el contenido externo.

  if (activos.some(elemento =>
    ["embeddable", "iframe"].includes(elemento.type)
  )) {
    throw new Error(
      "El contenido externo no esta habilitado."
    );
  }

  obtenerIdsImagenes(activos);

  // La escena solo se guarda despues de confirmar
  // que sus archivos existen en Storage.

  const elementosPersistibles = activos.map(elemento =>
    elemento.type === "image"
      ? { ...elemento, status: "saved" }
      : elemento
  );


  const configuracion = {};

  for (const campo of [
    "viewBackgroundColor",
    "gridSize",
    "gridStep",
    "gridModeEnabled"
  ]) {
    if (estado?.[campo] !== undefined) {
      configuracion[campo] = estado[campo];
    }
  }

  const bytes = new TextEncoder().encode(
    JSON.stringify(elementosPersistibles)
  ).length;

  if (bytes > 2097152) {
    throw new Error(
      "La pizarra supera el límite de almacenamiento."
    );
  }

  return {
    elementos: elementosPersistibles,
    estado: configuracion
  };
}

// ==========================================
// GUARDAR CONTENIDO
// ==========================================

export async function guardarPizarra(
  usuarioId,
  pizarraId,
  elementos,
  estado,
  version
) {
  verificarUsuario(usuarioId);

  const contenido = prepararContenido(
    elementos,
    estado
  );

  const resultado = obtenerResultado(
    await supabase
      .from(TABLA)
      .update(contenido)
      .eq("id", pizarraId)
      .eq("owner_id", usuarioId)
      .eq("version", version)
      .select(CAMPOS_LISTA)
      .maybeSingle()
  );

  if (!resultado) {
    const error = new Error(
      "La pizarra cambió en otra sesión o ya no está disponible."
    );

    error.codigo = "CONFLICTO_VERSION";

    throw error;
  }

  return resultado;
}

export async function obtenerPizarraGeneral(usuarioId) {

  const existentes = await listarPizarras(usuarioId);

  if (existentes.length > 1) {
    throw new Error("Existe mas de una pizarra general.");
  }

  if (existentes.length === 1) {
    return abrirPizarra(usuarioId, existentes[0].id);
  }

  let creada;

  try {

    creada = await crearPizarra(
      usuarioId,
      "Pizarra general"
    );

  } catch (error) {

    // Otra pestana pudo crearla simultaneamente.

    const actuales = await listarPizarras(usuarioId);

    if (actuales.length !== 1) throw error;

    creada = actuales[0];
  }

  return abrirPizarra(usuarioId, creada.id);
}
