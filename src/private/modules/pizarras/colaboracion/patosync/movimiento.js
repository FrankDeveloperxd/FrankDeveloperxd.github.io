/**
 * PatoSync Motion
 * Interpolacion visual independiente de la red.
 */

export function interpolarPunto(
  actual,
  destino,
  deltaMs
) {

  if (!actual) {
    return {
      x: destino.x,
      y: destino.y
    };
  }

  const dx = destino.x - actual.x;
  const dy = destino.y - actual.y;

  const distancia = Math.hypot(dx, dy);

  // Evitar animaciones residuales infinitas.

  if (distancia < 0.4) {
    return {
      x: destino.x,
      y: destino.y
    };
  }

  // Evitar recorridos artificiales ante
  // desplazamientos muy grandes.

  if (distancia > 500) {
    return {
      x: destino.x,
      y: destino.y
    };
  }

  const delta = Math.max(
    0,
    Math.min(deltaMs, 50)
  );

  const suavidad = 22;

  const factor =
    1 - Math.exp(-delta / suavidad);

  return {
    x: actual.x + dx * factor,
    y: actual.y + dy * factor
  };
}