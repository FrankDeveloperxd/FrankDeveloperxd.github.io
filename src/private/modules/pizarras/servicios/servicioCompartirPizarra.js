import { supabase } from "../../../shared/services/client";

async function administrarEnlace(pizarraId, accion) {

  if (!pizarraId) {
    throw new Error("No se selecciono una pizarra.");
  }

  const { data, error } = await supabase.rpc(
    "administrar_enlace_pizarra",
    {
      p_pizarra_id: pizarraId,
      p_accion: accion
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (
    !data ||
    typeof data.activo !== "boolean"
  ) {
    throw new Error(
      "No se pudo obtener el estado del enlace."
    );
  }

  return data;
}

export function consultarEnlacePizarra(pizarraId) {
  return administrarEnlace(pizarraId, "consultar");
}

export function activarEnlacePizarra(pizarraId) {
  return administrarEnlace(pizarraId, "activar");
}

export function revocarEnlacePizarra(pizarraId) {
  return administrarEnlace(pizarraId, "revocar");
}

export async function obtenerPizarraCompartida(token) {

  const { data, error } = await supabase.functions.invoke(
    "pizarras-compartidas",
    {
      body: { token }
    }
  );

  if (error) {
    throw new Error(
      "La pizarra no esta disponible o el enlace ha caducado."
    );
  }

  if (!data?.pizarra) {
    throw new Error("No se pudo recuperar la pizarra.");
  }

  return data;
}