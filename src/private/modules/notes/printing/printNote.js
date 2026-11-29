import DOMPurify from "dompurify";

const PRINT_CSS = [
  "@page { margin: 20mm; }",

  ".print-title {",
  "  text-align: center;",
  "  width: 100%;",
  "}",

  ".print-content {",
  "  max-width: 170mm;",
  "  margin-left: auto;",
  "  margin-right: auto;",
  "}",

  "* { box-sizing: border-box; }",

  "html, body {",
  "  margin: 0;",
  "  padding: 0;",
  "  background: #ffffff;",
  "  color: #1e293b;",
  "  font-family: Arial, sans-serif;",
  "  font-size: 11pt;",
  "  line-height: 1.65;",
  "  overflow: visible;",
  "  print-color-adjust: exact;",
  "  -webkit-print-color-adjust: exact;",
  "}",

  ".print-title {",
  "  margin: 0 0 24px;",
  "  font-size: 24pt;",
  "  font-weight: 700;",
  "  overflow-wrap: anywhere;",
  "}",

  ".print-content {",
  "  width: 100%;",
  "  overflow-wrap: anywhere;",
  "}",

  "h1, h2, h3, h4 {",
  "  line-height: 1.3;",
  "  break-after: avoid;",
  "}",

  "p {",
  "  margin: 0 0 12px;",
  "  orphans: 3;",
  "  widows: 3;",
  "}",

  "img {",
  "  max-width: 100% !important;",
  "  max-height: 230mm;",
  "  height: auto !important;",
  "  object-fit: contain;",
  "  break-inside: avoid;",
  "}",

  "figure {",
  "  margin: 16px 0;",
  "  break-inside: avoid;",
  "}",

  "table {",
  "  width: 100%;",
  "  border-collapse: collapse;",
  "  table-layout: fixed;",
  "  margin: 16px 0;",
  "}",

  "td, th {",
  "  border: 1px solid #bfc9d6;",
  "  padding: 8px;",
  "  text-align: left;",
  "  vertical-align: top;",
  "  overflow-wrap: anywhere;",
  "}",

  "th { background: #edf2f7; }",
  "thead { display: table-header-group; }",
  "tr { break-inside: avoid; }",

  "pre {",
  "  background: #edf1f6;",
  "  color: #1e293b;",
  "  border: 1px solid #d5dce6;",
  "  padding: 12px;",
  "  border-radius: 6px;",
  "  white-space: pre-wrap;",
  "  overflow-wrap: anywhere;",
  "  overflow: visible;",
  "  font-size: 9pt;",
  "}",

  "code { font-family: Consolas, monospace; }",

  "blockquote {",
  "  border-left: 3px solid #8054c8;",
  "  padding-left: 14px;",
  "  margin-left: 0;",
  "}",

  "mark { background: #fff1a8; }",
  "a { color: #2458c6; }",
  "li { margin-bottom: 4px; }",

  "ul[data-type='taskList'] {",
  "  list-style: none;",
  "  padding-left: 0;",
  "}",

  "li[data-type='taskItem'] {",
  "  display: flex;",
  "  gap: 8px;",
  "}",

  "li[data-type='taskItem'] > div { flex: 1; }",

  ".ProseMirror-trailingBreak,",
  ".column-resize-handle,",
  ".resize-handle,",
  "button,",
  "[role='toolbar'] { display: none !important; }"
].join("\n");

function waitForImages(doc) {
  const images = Array.from(doc.images);

  return Promise.all(images.map(img => {
    if (img.complete) {
      return Promise.resolve(img.naturalWidth > 0);
    }

    return new Promise(resolve => {
      let timer;

      const finish = success => {
        clearTimeout(timer);
        img.removeEventListener("load", loaded);
        img.removeEventListener("error", failed);
        resolve(success);
      };

      const loaded = () => finish(true);
      const failed = () => finish(false);

      img.addEventListener("load", loaded, { once: true });
      img.addEventListener("error", failed, { once: true });

      timer = setTimeout(() => finish(false), 10000);
    });
  }));
}

export async function printNote({ editor, title }) {
  if (!editor || editor.isDestroyed || !editor.view?.dom) {
    throw new Error("Editor no disponible.");
  }

  // Tomar el contenido visible para conservar las imagenes
  // que el editor ya ha resuelto y cargado.

  const original = editor.view.dom;
  const clone = original.cloneNode(true);

  const originalImages = original.querySelectorAll("img");
  const copiedImages = clone.querySelectorAll("img");

  copiedImages.forEach((img, index) => {
    const source = originalImages[index];

    if (source?.currentSrc) {
      img.setAttribute("src", source.currentSrc);
    }

    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    img.setAttribute("loading", "eager");
  });

  const originalChecks = original.querySelectorAll(
    'input[type="checkbox"]'
  );

  clone.querySelectorAll(
    'input[type="checkbox"]'
  ).forEach((checkbox, index) => {
    checkbox.toggleAttribute(
      "checked",
      Boolean(originalChecks[index]?.checked)
    );
  });

  clone.querySelectorAll(
    "button, .column-resize-handle, .resize-handle"
  ).forEach(element => element.remove());

  // Sanitizar sin modificar el documento original.

  const clean = DOMPurify.sanitize(clone.innerHTML, {
    RETURN_DOM_FRAGMENT: true,
    FORBID_TAGS: [
      "script", "iframe", "object", "embed",
      "style", "form", "button", "textarea",
      "select", "link", "meta"
    ],
    FORBID_ATTR: ["contenteditable", "autofocus"]
  });

  // Crear un documento temporal, separado de la aplicacion.

  const frame = document.createElement("iframe");

  frame.title = "Documento para impresion";

  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute(
    "sandbox",
    "allow-same-origin allow-modals"
  );

  frame.style.cssText = [
    "position:fixed",
    "left:-10000px",
    "top:0",
    "width:794px",
    "height:1123px",
    "border:0",
    "pointer-events:none"
  ].join(";");

  document.body.appendChild(frame);

  const cleanup = () => {
    if (frame.isConnected) frame.remove();
  };

  try {
    const doc = frame.contentDocument;
    const win = frame.contentWindow;

    if (!doc || !win) {
      throw new Error("No se pudo crear la vista de impresion.");
    }

    doc.documentElement.lang = "es";
    doc.title = title?.trim() || "Bloc de notas";

    const style = doc.createElement("style");
    style.textContent = PRINT_CSS;
    doc.head.appendChild(style);

    const heading = doc.createElement("h1");
    heading.className = "print-title";
    heading.textContent = doc.title;

    const content = doc.createElement("main");
    content.className = "print-content";
    content.appendChild(doc.importNode(clean, true));

    doc.body.replaceChildren(heading, content);

    const imageResults = await waitForImages(doc);

    if (imageResults.some(result => !result)) {
      throw new Error(
        "Una o varias imagenes no pudieron cargarse."
      );
    }

    if (doc.fonts?.ready) {
      await doc.fonts.ready;
    }

    win.addEventListener("afterprint", cleanup, {
      once: true
    });

    win.focus();
    win.print();

  } catch (error) {
    cleanup();
    throw error;
  }
}
