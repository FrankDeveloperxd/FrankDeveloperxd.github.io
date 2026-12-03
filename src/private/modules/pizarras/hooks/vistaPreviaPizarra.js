const TIPOS = new Set([
  "freedraw",
  "line",
  "arrow",
  "rectangle",
  "ellipse",
  "diamond"
]);

const numeroValido = n =>
  Number.isFinite(n) && Math.abs(n) <= 100000000;

export function prepararVistaPrevia(elemento) {

  if (
    !elemento ||
    elemento.isDeleted ||
    !TIPOS.has(elemento.type)
  ) return null;

  const puntosOriginales = elemento.points || [];

  // Limitar el peso del mensaje en dibujos largos.

  const paso = Math.max(
    1,
    Math.ceil(puntosOriginales.length / 512)
  );

  const puntos = puntosOriginales.filter(
    (_, i) =>
      i % paso === 0 ||
      i === puntosOriginales.length - 1
  );

  return validarVistaPrevia({
    id: elemento.id,
    tipo: elemento.type,
    x: elemento.x,
    y: elemento.y,
    ancho: elemento.width,
    alto: elemento.height,
    angulo: elemento.angle || 0,
    color: elemento.strokeColor,
    grosor: elemento.strokeWidth,
    opacidad: elemento.opacity,
    puntos
  });
}

export function validarVistaPrevia(p) {

  if (
    !p ||
    typeof p.id !== "string" ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(p.id) ||
    !TIPOS.has(p.tipo) ||
    ![
      p.x, p.y,
      p.ancho, p.alto,
      p.angulo
    ].every(numeroValido) ||
    !Array.isArray(p.puntos) ||
    p.puntos.length > 513
  ) return null;

  if (!p.puntos.every(
    punto =>
      Array.isArray(punto) &&
      punto.length === 2 &&
      punto.every(numeroValido)
  )) return null;

  return {
    ...p,

    color:
      typeof p.color === "string" &&
      /^#[0-9a-f]{3,8}$/i.test(p.color)
        ? p.color
        : "#1e1e1e",

    grosor: Number.isFinite(p.grosor)
      ? Math.max(0.5, Math.min(p.grosor, 40))
      : 2,

    opacidad: Number.isFinite(p.opacidad)
      ? Math.max(0, Math.min(p.opacidad, 100))
      : 100
  };
}

function dibujar(ctx, p) {

  ctx.save();

  ctx.translate(p.x, p.y);

  ctx.translate(p.ancho / 2, p.alto / 2);
  ctx.rotate(p.angulo);
  ctx.translate(-p.ancho / 2, -p.alto / 2);

  ctx.strokeStyle = p.color;
  ctx.fillStyle = p.color;

  ctx.globalAlpha = p.opacidad / 100;
  ctx.lineWidth = p.grosor;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();

  if (
    ["freedraw", "line", "arrow"].includes(p.tipo)
  ) {

    if (p.puntos.length) {

      const [x, y] = p.puntos[0];

      ctx.moveTo(x, y);

      for (const punto of p.puntos.slice(1)) {
        ctx.lineTo(punto[0], punto[1]);
      }

      if (p.puntos.length === 1) {
        ctx.lineTo(x + 0.1, y + 0.1);
      }
    }

  } else if (p.tipo === "ellipse") {

    ctx.ellipse(
      p.ancho / 2,
      p.alto / 2,
      Math.abs(p.ancho / 2),
      Math.abs(p.alto / 2),
      0,
      0,
      Math.PI * 2
    );

  } else if (p.tipo === "diamond") {

    ctx.moveTo(p.ancho / 2, 0);
    ctx.lineTo(p.ancho, p.alto / 2);
    ctx.lineTo(p.ancho / 2, p.alto);
    ctx.lineTo(0, p.alto / 2);

    ctx.closePath();

  } else {

    ctx.rect(0, 0, p.ancho, p.alto);
  }

  ctx.stroke();
  ctx.restore();
}

export function montarVistaPrevia(
  canvas,
  apiEditor,
  almacen
) {

  const ctx = canvas.getContext("2d");

  let cuadro = 0;
  let siguiente = 0;
  let destruido = false;

  function actualizar(tiempo = 0) {

    cuadro = 0;

    if (destruido) return;

    const api = apiEditor.current;

    if (!api) return;

    const estado = api.getAppState();

    const ancho = canvas.clientWidth;
    const alto = canvas.clientHeight;

    const dpr = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    const w = Math.round(ancho * dpr);
    const h = Math.round(alto * dpr);

    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, ancho, alto);

    const existentes = new Set(
      api.getSceneElementsIncludingDeleted().map(
        e => e.id
      )
    );

    const zoom = estado.zoom?.value || 1;

    ctx.save();

    ctx.scale(zoom, zoom);
    ctx.translate(estado.scrollX, estado.scrollY);

    for (const [id, datos] of almacen.mapa) {

      if (
        Date.now() - datos.recibido > 4000 ||
        existentes.has(datos.figura.id)
      ) {

        almacen.mapa.delete(id);
        continue;
      }

      dibujar(ctx, datos.figura);
    }

    ctx.restore();

    if (almacen.mapa.size) {
      // No es necesario renderizar a 60 FPS.
      siguiente = window.setTimeout(solicitar, 40);
    }
  }

  function solicitar() {

    if (destruido) return;

    clearTimeout(siguiente);

    if (!cuadro) {
      cuadro = requestAnimationFrame(actualizar);
    }
  }

  almacen.avisar = solicitar;

  const observador = new ResizeObserver(solicitar);

  observador.observe(canvas);

  solicitar();

  return () => {

    destruido = true;

    cancelAnimationFrame(cuadro);
    clearTimeout(siguiente);

    observador.disconnect();

    if (almacen.avisar === solicitar) {
      almacen.avisar = null;
    }

    ctx.clearRect(
      0, 0, canvas.width, canvas.height
    );
  };
}