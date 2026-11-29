import { Collaboration } from "@tiptap/extension-collaboration";
import {
    FIELD,
    REMOTE,
    collaborationExtensions,
    createSession,
    readState,
    saveState,
    mergeState
  } from "./collaboration/collaborativeDocument.js";
import React, {
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  EditorContent,
  useEditor
} from "@tiptap/react";

import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  ListTodo,
  Table2,
  Quote,
  Code2,
  Highlighter,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Minus,
  Pencil
} from "lucide-react";

import DOMPurify from "dompurify";

import { supabase } from "../../../shared/services/client";

import {
  sharedNoteExtensions,
  normalizeSharedNoteContent
} from "../NoteEditor.jsx";

import "./SharedNoteEditor.css";

function createExtensions(token) {
  let imageRequest = null;
  let expires = 0;

  async function getImages() {
    if (!imageRequest || Date.now() >= expires) {
      expires = Date.now() + 300000;

      imageRequest = supabase.functions.invoke(
        "shared-note-images",
        { body: { token } }
      ).then(({ data, error }) => {
        if (error) throw error;

        return Object.fromEntries(
          (data?.images || []).map(item => [
            item.path, item.url
          ])
        );
      }).catch(error => {
        imageRequest = null;
        throw error;
      });
    }

    return imageRequest;
  }

  return sharedNoteExtensions.map(extension => {
    if (extension.name !== "image") return extension;

    return extension.extend({
      addNodeView() {
        return ({ node }) => {
          const image = document.createElement("img");

          image.alt = node.attrs.alt || "Imagen de la nota";
          image.style.maxWidth = "100%";
          image.style.height = "auto";

          const width = Number(node.attrs.width);

          if (Number.isFinite(width) && width > 0) {
            image.style.width = width + "px";
          }

          let active = true;

          void getImages().then(images => {
            if (active && images[node.attrs.storagePath]) {
              image.src = images[node.attrs.storagePath];
            }
          }).catch(() => {
            image.alt = "No se pudo cargar la imagen";
          });

          return {
            dom: image,
            destroy() {
              active = false;
            }
          };
        };
      }
    });
  });
}

const tools = [
  [Bold, "Negrita", c => c.toggleBold()],
  [Italic, "Cursiva", c => c.toggleItalic()],
  [Underline, "Subrayado", c => c.toggleUnderline()],
  [Strikethrough, "Tachado", c => c.toggleStrike()],
  [Heading1, "Titulo", c => c.toggleHeading({ level: 1 })],
  [Heading2, "Subtitulo", c => c.toggleHeading({ level: 2 })],
  [List, "Vinetas", c => c.toggleBulletList()],
  [ListOrdered, "Numeracion", c => c.toggleOrderedList()],
  [ListTodo, "Tareas", c => c.toggleTaskList()],
  [Table2, "Tabla", c => c.insertTable({
    rows: 3,
    cols: 3,
    withHeaderRow: true
  })],
  [Quote, "Cita", c => c.toggleBlockquote()],
  [Code2, "Codigo", c => c.toggleCodeBlock()],
  [Highlighter, "Resaltar", c => c.toggleHighlight()],
  [AlignLeft, "Izquierda", c => c.setTextAlign("left")],
  [AlignCenter, "Centrar", c => c.setTextAlign("center")],
  [AlignRight, "Derecha", c => c.setTextAlign("right")],
  [Minus, "Separador", c => c.setHorizontalRule()]
];



function CollaborativeEditor({
  token,
  session,
  extensions
}) {
  const { doc, schema, epoch } = session;

  const metadata = doc.getMap("metadata");

  const [title, setTitle] = useState(
    () => String(metadata.get("title") || "")
  );

  const [status, setStatus] = useState("saved");

  const dirty = useRef(false);
  const blocked = useRef(false);
  const retry = useRef(null);

  const collaborativeExtensions = useMemo(
    () => [
      ...extensions,

      Collaboration.configure({
        document: doc,
        field: FIELD
      })
    ],
    [extensions, doc]
  );

  const editor = useEditor({
    extensions: collaborativeExtensions,
    immediatelyRender: false,

    enableContentCheck: true,

    onContentError() {
      blocked.current = true;
      setStatus("invalid");
    },

    editorProps: {
      attributes: {
        class: "note-rich-content",
        "aria-label": "Documento colaborativo"
      },

      handlePaste(view, event) {
        if (event.clipboardData?.files?.length) {
          event.preventDefault();
          return true;
        }

        return false;
      },

      handleDrop(view, event) {
        if (event.dataTransfer?.files?.length) {
          event.preventDefault();
          return true;
        }

        return false;
      }
    }

  }, [collaborativeExtensions]);

  useEffect(() => {
    if (!editor) return;

    let active = true;
    let running = false;
    let pending = false;
    let timer = null;
    let timerDue = 0;
    let needsRead = true;

    // COLLAB LOW LATENCY V1
    const WRITE_DELAY = 80;
    const RETRY_DELAY = 1500;
    const POLLING_DELAY = 1000;
    let version = session.version;
    let sequence = 0;

    function stop(nextStatus) {
      blocked.current = true;
      editor.setEditable(false);
      setStatus(nextStatus);
    }

    function schedule(delay = WRITE_DELAY) {
      if (!active || blocked.current) return;

      if (running) {
        pending = true;
        return;
      }

      const due = performance.now() + delay;

      if (timer !== null) {
        // Una notificacion urgente puede adelantar
        // una sincronizacion pendiente.

        if (due >= timerDue) return;

        clearTimeout(timer);
      }

      timerDue = due;

      timer = window.setTimeout(() => {
        timer = null;
        void synchronize();
      }, delay);
    }

    function requestRemote() {
      needsRead = true;
      schedule(0);
    }

    async function synchronize() {
      if (!active || blocked.current) return;

      if (running) {
        pending = true;
        return;
      }

      running = true;
      pending = false;

      let failed = false;

      try {
        if (needsRead || !dirty.current) {
          needsRead = false;

          // Recuperar cambios persistidos antes de guardar.
        const remote = await readState(
          token,
          version,
          epoch
        );

        if (!active) return;

        if (
          !remote ||
          remote.status === "unavailable"
        ) {
          stop("unavailable");
          return;
        }

        // El propietario modifico el documento
        // desde el editor privado o cambio la sesion.
        if (
          remote.status === "initial" ||
          (
            remote.status === "ready" &&
            remote.epoch !== epoch
          )
        ) {
          stop("reset");
          return;
        }

        if (remote.status === "ready") {
          // CRDT: fusionar, nunca reemplazar el documento.
          mergeState(doc, remote.state, schema);
          version = remote.version;
        } else if (remote.status !== "unchanged") {
          throw new Error("Respuesta inesperada.");
        }
        }

        if (!dirty.current) {
          setStatus("saved");
          return;
        }

        const snapshotSequence = sequence;

        setStatus("saving");

        const result = await saveState({
          token,
          version,
          epoch,
          doc
        });

        if (!active) return;

        if (result?.status === "unavailable") {
          stop("unavailable");
          return;
        }

        if (result?.status === "reset") {
          stop("reset");
          return;
        }

        if (result?.status === "conflict") {
          // Otro colaborador guardo primero.
          // Recuperar su estado y fusionar otra vez.

          needsRead = true;
          pending = true;
          setStatus("merging");
          return;
        }

        if (result?.status !== "saved") {
          throw new Error("No se pudo guardar.");
        }

        version = result.version;

        if (sequence === snapshotSequence) {
          dirty.current = false;
          setStatus("saved");
        } else {
          pending = true;
          setStatus("dirty");
        }

      } catch (error) {
        failed = true;
        needsRead = true;

        if (active && !blocked.current) {
          console.error(
            "Error de sincronizacion colaborativa:",
            error
          );

          setStatus("error");
        }

      } finally {
        running = false;

        if (
          active &&
          !blocked.current &&
          (pending || dirty.current)
        ) {
          schedule(failed ? RETRY_DELAY : WRITE_DELAY);
        }
      }
    }

    function onDocumentUpdate(update, origin) {
      if (!active) return;

      setTitle(
        String(metadata.get("title") || "")
      );

      if (origin === REMOTE) return;

      dirty.current = true;
      sequence++;

      if (!blocked.current) {
        setStatus("dirty");

        // Agrupar pulsaciones, sin esperar a que
        // el usuario termine de escribir.
        schedule(WRITE_DELAY);
      }
    }

    doc.on("update", onDocumentUpdate);

    // Usar el canal existente solamente como aviso.
    // No aceptar contenido arbitrario por broadcast.

    const channel = supabase
      .channel("shared-note:" + token, {
        config: {
          private: true
        }
      })
      .on(
        "broadcast",
        { event: "note_changed" },
        () => requestRemote()
      )
      .on(
        "broadcast",
        { event: "collaboration_saved" },
        () => requestRemote()
      )
      .subscribe(status => {
        if (status === "SUBSCRIBED") {
          console.info("[Notas] Realtime conectado");
          requestRemote();
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          console.warn(
            "[Notas] Realtime no disponible; usando respaldo."
          );
        }
      });

    // Respaldo si Realtime se desconecta.
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        requestRemote();
      }
    }, POLLING_DELAY);

    function onVisibility() {
      if (document.visibilityState === "visible") {
        requestRemote();
      }
    }

    function warn(event) {
      if (!dirty.current) return;

      event.preventDefault();
      event.returnValue = "";
    }

    document.addEventListener(
      "visibilitychange",
      onVisibility
    );

    window.addEventListener("online", onVisibility);
    window.addEventListener("beforeunload", warn);

    retry.current = () => requestRemote();

    schedule(0);

    return () => {
      active = false;

      doc.off("update", onDocumentUpdate);

      if (timer !== null) clearTimeout(timer);

      clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        onVisibility
      );

      window.removeEventListener(
        "online",
        onVisibility
      );

      window.removeEventListener(
        "beforeunload",
        warn
      );

      void supabase.removeChannel(channel);

      retry.current = null;
    };

  }, [editor, session, token, doc, schema, epoch]);

  const locked = [
    "unavailable",
    "reset",
    "invalid"
  ].includes(status);

  useEffect(() => {
    if (locked && editor) {
      editor.setEditable(false);
    }
  }, [locked, editor]);

  const messages = {
    saved: "Cambios sincronizados",
    dirty: "Sincronizando...",
    saving: "Guardando...",
    merging: "Combinando cambios...",
    error: "Sin conexion o error de sincronizacion.",
    unavailable: "El enlace ya no permite editar.",
    reset: "La sesion cambio. Copia tu borrador y recarga.",
    invalid: "El documento contiene un estado incompatible."
  };

  return (
    <main className="nse-page">

      <header className="nse-header">
        <strong>Documento compartido</strong>

        <span className="nse-role">
          <Pencil size={14}/>
          Editor colaborativo
        </span>
      </header>

      <section className="nse-paper">

        <div className="nse-status" role="status">
          {messages[status]}

          {status === "error" && (
            <button
              type="button"
              onClick={() => retry.current?.()}
            >
              Reintentar
            </button>
          )}
        </div>

        <input
          className="nse-title"
          aria-label="Titulo del documento"
          value={title}
          maxLength={150}
          disabled={locked}
          onChange={event => {
            const value = event.target.value;
            metadata.set("title", value);
            setTitle(value);
          }}
        />

        <div
          className="nse-toolbar"
          role="toolbar"
          aria-label="Formato del documento"
        >
          {tools.map(([Icon, label, action]) => (
            <button
              type="button"
              key={label}
              title={label}
              aria-label={label}
              disabled={!editor || locked}
              onMouseDown={event => event.preventDefault()}
              onClick={() => {
                if (editor?.isEditable && !locked) {
                  action(editor.chain().focus()).run();
                }
              }}
            >
              <Icon size={18}/>
            </button>
          ))}
        </div>

        <EditorContent
          editor={editor}
          className="nse-content"
        />

      </section>

    </main>
  );
}

// ==========================================
// 04. INICIAR SESION ANTES DE EDITAR
// ==========================================

export default function SharedNoteEditor({ token }) {
  const [session, setSession] = useState(null);
  const [error, setError] = useState("");

  const extensions = useMemo(
    () => collaborationExtensions(
      createExtensions(token)
    ),
    [token]
  );

  useEffect(() => {
    let active = true;
    let currentSession = null;

    setSession(null);
    setError("");

    async function initialize() {
      try {
        const result = await createSession({
          token,
          extensions,
          normalize: normalizeSharedNoteContent
        });

        if (!active) {
          result.doc.destroy();
          return;
        }

        currentSession = result;
        setSession(result);

      } catch (error) {
        if (active) {
          setError(
            error.message ||
            "No se pudo iniciar la colaboracion."
          );
        }
      }
    }

    void initialize();

    return () => {
      active = false;
      currentSession?.doc.destroy();
    };

  }, [token, extensions]);

  if (!session) {
    return (
      <main className="nse-page">
        <section className="nse-paper">
          <p role={error ? "alert" : "status"}>
            {error || "Conectando documento colaborativo..."}
          </p>
        </section>
      </main>
    );
  }

  return (
    <CollaborativeEditor
      key={session.epoch}
      token={token}
      session={session}
      extensions={extensions}
    />
  );
}
