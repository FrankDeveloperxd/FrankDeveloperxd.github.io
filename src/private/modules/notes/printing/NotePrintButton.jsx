import React, { useState } from "react";
import { Printer } from "lucide-react";
import { notifyWorkspace } from "../../../shared/notifications/WorkspaceToasts.jsx";
import { printNote } from "./printNote.js";

export default function NotePrintButton({
  editor,
  title,
  disabled
}) {
  const [printing, setPrinting] = useState(false);

  async function handlePrint() {
    if (!editor || disabled || printing) return;

    setPrinting(true);

    try {
      await printNote({ editor, title });
    } catch (error) {
      console.error("Error de impresion:", error);

      notifyWorkspace(
        "error",
        "No se pudo preparar el documento para imprimir."
      );
    } finally {
      setPrinting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handlePrint}
      disabled={disabled || printing}
      aria-busy={printing}
      title="Imprimir o guardar como PDF"
    >
      <Printer size={17} aria-hidden="true"/>

      {printing ? "Preparando..." : "Imprimir"}
    </button>
  );
}
