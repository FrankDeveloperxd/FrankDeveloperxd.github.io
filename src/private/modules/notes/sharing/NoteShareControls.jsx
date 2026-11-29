import { Globe, LockKeyhole } from "lucide-react";
import { notifyWorkspace } from "../../../shared/notifications/WorkspaceToasts.jsx";
import React, { useEffect, useState } from "react";
import { Share2, Copy, Check, Link2Off, X, Link2 } from "lucide-react";
import { supabase } from "../../../shared/services/client";
import "./NoteSharing.css";

export default function NoteShareControls({ noteId, user }) {
  const [open, setOpen] = useState(false);
  const [share, setShare] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");

      const { data, error: loadError } = await supabase
        .from("workspace_note_shares")
        .select("id, token, active, access_mode")
        .eq("note_id", noteId)
        .maybeSingle();

      if (!active) return;

      if (loadError) setError(loadError.message);
      else setShare(data);

      setLoading(false);
    }

    void load();

    return () => { active = false; };
  }, [noteId]);

  const url = share?.active
    ? `${window.location.origin}/compartir?token=${share.token}`
    : "";

  async function activate() {
    if (busy || !user?.id) return;

    setBusy(true);
    setError("");

    try {
      let result;

      if (share) {
        // Reactivar usando otro token: el enlace revocado no vuelve a funcionar.
        result = await supabase
          .from("workspace_note_shares")
          .update({
            active: true,
            access_mode: "read",
            token: crypto.randomUUID()
          })
          .eq("id", share.id)
          .eq("owner_id", user.id)
          .select("id, token, active, access_mode")
          .single();
      } else {
        result = await supabase
          .from("workspace_note_shares")
          .insert({
            note_id: noteId,
            owner_id: user.id
          })
          .select("id, token, active, access_mode")
          .single();
      }

      if (result.error) throw result.error;
      setShare(result.data);
      notifyWorkspace("success", "Enlace de lectura activado.");
      // LIVE NOTE SHARE V2
      window.dispatchEvent(
        new CustomEvent("workspace-note-share-changed")
      );
    } catch (err) {
      setError(err.message || "No se pudo generar el enlace.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!share || busy) return;

    setBusy(true);
    setError("");

    const { data, error: revokeError } = await supabase
      .from("workspace_note_shares")
      .update({ active: false })
      .eq("id", share.id)
      .eq("owner_id", user.id)
      .select("id, token, active, access_mode")
      .single();

    if (revokeError) {
      setError(revokeError.message);
    } else {
      setShare(data);
      notifyWorkspace("success", "Enlace de lectura revocado.");
      window.dispatchEvent(
        new CustomEvent("workspace-note-share-changed")
      );
    }

    setBusy(false);
  }


  async function changeAccess(mode) {
    if (!share?.active || busy) return;

    if (!["read", "edit"].includes(mode)) return;
    if (mode === share.access_mode) return;

    setBusy(true);
    setError("");
    setCopied(false);

    try {
      const { data, error: permissionError } =
        await supabase.rpc(
          "set_workspace_note_share_access",
          {
            p_share_id: share.id,
            p_mode: mode
          }
        );

      if (permissionError) throw permissionError;

      setShare(data);

      notifyWorkspace(
        "success",
        "Permiso actualizado. Copia el nuevo enlace."
      );

      window.dispatchEvent(
        new CustomEvent("workspace-note-share-changed")
      );

    } catch (err) {
      setError(
        err.message || "No se pudo cambiar el permiso."
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      notifyWorkspace("info", "Enlace copiado.");
    } catch {
      setError("No se pudo copiar automáticamente. Selecciona el enlace.");
    }
  }

  return (
    <div className="ns-toolbar">
      <button data-note-action="share" type="button" className="ns-share-button"
        onClick={() => { setCopied(false); setOpen(true); }}>
        <Share2 size={16}/>
        Compartir
      </button>

      {open && (
        <div className="ns-backdrop" onMouseDown={e => {
          if (e.target === e.currentTarget && !busy) setOpen(false);
        }}>
          <section
  className="ns-dialog ns-compact-share"
  role="dialog"
  aria-modal="true"
  aria-label="Compartir documento"
>

  <div className="ns-compact-heading">
    <h2>Compartir documento</h2>

    <button
      type="button"
      className="ns-compact-close"
      aria-label="Cerrar"
      disabled={busy}
      onClick={() => setOpen(false)}
    >
      <X size={18}/>
    </button>
  </div>

  {loading ? (
    <p className="ns-compact-muted">
      Consultando acceso...
    </p>
  ) : (
    <>
      <h3 className="ns-compact-subtitle">
        Acceso general
      </h3>

      <div className="ns-compact-access">

        <div
          className={
            "ns-compact-icon " +
            (share?.active ? "is-public" : "is-private")
          }
        >
          {share?.active
            ? <Globe size={21}/>
            : <LockKeyhole size={21}/>
          }
        </div>

        <div className="ns-compact-description">

          <strong>
            {share?.active
              ? "Cualquiera con el enlace"
              : "Acceso restringido"}
          </strong>

          <p>
            {share?.active
              ? (share.access_mode === "edit"
  ? "Puede editar el documento."
  : "Puede visualizar el documento.")
              : "Solo el propietario tiene acceso."}
          </p>

        </div>

        {share?.active && (
          <select
            className="ns-compact-permission"
            aria-label="Permiso del enlace"
            value={share.access_mode || "read"}
            onChange={event => changeAccess(event.target.value)}
            disabled={busy}
          >
            <option value="read">
              Lector
            </option>

            <option value="edit">
              Editor
            </option>
          </select>
        )}

      </div>

      {error && share?.active && (
        <input
          className="ns-compact-fallback-url"
          value={url}
          aria-label="Enlace compartido"
          readOnly
          onFocus={event => event.target.select()}
        />
      )}

      <div className="ns-compact-footer">

        {share?.active ? (
          <>
            <button
              type="button"
              className="ns-compact-revoke"
              disabled={busy}
              onClick={revoke}
            >
              Revocar enlace
            </button>

            <button
              type="button"
              className="ns-compact-primary"
              disabled={busy}
              onClick={copyUrl}
            >
              {copied
                ? <Check size={16}/>
                : <Link2 size={16}/>
              }

              {copied
                ? "Enlace copiado"
                : "Copiar enlace"}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="ns-compact-primary"
            disabled={busy}
            onClick={activate}
          >
            <Link2 size={16}/>

            {busy
              ? "Generando..."
              : "Generar enlace"}
          </button>
        )}

      </div>
    </>
  )}

  {error && (
    <p className="ns-error" role="alert">
      {error}
    </p>
  )}

</section>
        </div>
      )}
    </div>
  );
}
