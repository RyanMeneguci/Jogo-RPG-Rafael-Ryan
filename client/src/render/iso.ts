import { TILE_ALTURA, TILE_LARGURA } from '@jogo/shared';

/** Coordenada do mundo (tiles) → pixels isométricos. */
export function paraTela(x: number, y: number) {
  return { x: ((x - y) * TILE_LARGURA) / 2, y: ((x + y) * TILE_ALTURA) / 2 };
}

/** Inverso de paraTela. */
export function paraMundo(px: number, py: number) {
  const a = px / (TILE_LARGURA / 2);
  const b = py / (TILE_ALTURA / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}
