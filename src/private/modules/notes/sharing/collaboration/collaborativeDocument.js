import * as Y from "yjs";

import {
  getSchema,
  generateJSON
} from "@tiptap/core";

import {
  prosemirrorJSONToYDoc,
  yDocToProsemirrorJSON
} from "@tiptap/y-tiptap";

import DOMPurify from "dompurify";

import { supabase } from "../../../../shared/services/client";

export const FIELD = "default";
export const REMOTE = Symbol("remote-update");

export function collaborationExtensions(extensions) {
  return extensions.map(extension =>
    extension.name === "starterKit"
      ? extension.configure({ undoRedo: false })
      : extension
  );
}

function encode(bytes) {
  let binary = "";

  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(
      ...bytes.subarray(i, i + 8192)
    );
  }

  return btoa(binary);
}

function decode(value) {
  if (
    typeof value !== "string" ||
    value.length > 1500000
  ) {
    throw new Error("Estado colaborativo invalido.");
  }

  return Uint8Array.from(
    atob(value),
    character => character.charCodeAt(0)
  );
}

export async function readState(
  token,
  version = null,
  epoch = null
) {
  const { data, error } = await supabase.rpc(
    "read_note_collaboration",
    {
      p_token: token,
      p_known_version: version,
      p_epoch: epoch
    }
  );

  if (error) throw error;
  return data;
}

export async function saveState({
  token,
  version,
  epoch,
  doc
}) {
  const document = yDocToProsemirrorJSON(doc, FIELD);

  const state = encode(
    Y.encodeStateAsUpdate(doc)
  );

  if (state.length > 1500000) {
    throw new Error(
      "El documento excede el limite colaborativo."
    );
  }

  const { data, error } = await supabase.rpc(
    "save_note_collaboration",
    {
      p_token: token,
      p_version: version,
      p_epoch: epoch,
      p_state: state,
      p_title: String(
        doc.getMap("metadata").get("title") || ""
      ),
      p_document: document
    }
  );

  if (error) throw error;

  return data;
}

function validate(doc, schema) {
  const json = yDocToProsemirrorJSON(doc, FIELD);
  schema.nodeFromJSON(json).check();
}

export function mergeState(doc, state, schema) {
  const update = decode(state);

  // Validar el estado combinado antes de aplicarlo.
  const candidate = new Y.Doc();

  try {
    Y.applyUpdate(
      candidate,
      Y.encodeStateAsUpdate(doc)
    );

    Y.applyUpdate(candidate, update);

    validate(candidate, schema);

    Y.applyUpdate(doc, update, REMOTE);

  } finally {
    candidate.destroy();
  }
}

export async function createSession({
  token,
  extensions,
  normalize
}) {
  const schema = getSchema(extensions);

  // Una unica inicializacion para todos los usuarios.
  // Si otro editor gana la carrera, recuperar su estado.

  for (let attempt = 0; attempt < 5; attempt++) {
    const remote = await readState(token);

    if (!remote || remote.status === "unavailable") {
      throw new Error(
        "El enlace de edicion no esta disponible."
      );
    }

    if (remote.status === "ready") {
      const doc = new Y.Doc();

      try {
        Y.applyUpdate(doc, decode(remote.state), REMOTE);
        validate(doc, schema);

        return {
          doc,
          schema,
          epoch: remote.epoch,
          version: remote.version
        };

      } catch (error) {
        doc.destroy();
        throw error;
      }
    }

    if (remote.status !== "initial") {
      throw new Error(
        "No se pudo iniciar la colaboracion."
      );
    }

    const html = DOMPurify.sanitize(
      normalize(remote.content || "")
    );

    const json = generateJSON(html, extensions);

    schema.nodeFromJSON(json).check();

    const doc = prosemirrorJSONToYDoc(
      schema,
      json,
      FIELD
    );

    doc.getMap("metadata").set(
      "title",
      remote.title || ""
    );

    try {
      const result = await saveState({
        token,
        version: remote.version,
        epoch: null,
        doc
      });

      if (result?.status === "saved") {
        return {
          doc,
          schema,
          epoch: result.epoch,
          version: result.version
        };
      }

      doc.destroy();

      if (result?.status === "unavailable") {
        throw new Error("El enlace fue revocado.");
      }

    } catch (error) {
      doc.destroy();
      throw error;
    }
  }

  throw new Error(
    "No se pudo inicializar la sesion colaborativa."
  );
}
