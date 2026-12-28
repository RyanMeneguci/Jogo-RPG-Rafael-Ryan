import { bloqueado, tileEm, type Zona } from '@jogo/shared';
import type { Ator } from './cena';

export function desenharMinimapa(ctx: CanvasRenderingContext2D, zona: Zona, atores: Ator[]) {
  const e = ctx.canvas.width / zona.largura;
  for (let j = 0; j < zona.altura; j++)
    for (let i = 0; i < zona.largura; i++) {
      ctx.fillStyle = tileEm(zona, i, j) === 'agua' ? '#2a5f7d' : bloqueado(zona, i, j) ? '#1b181c' : '#57504a';
      ctx.fillRect(i * e, j * e, e + 0.5, e + 0.5);
    }
  for (const a of atores) {
    ctx.fillStyle = a.proprio ? '#ffe28a' : '#6ec6ff';
    ctx.fillRect(a.x * e - 2, a.y * e - 2, 5, 5);
  }
}
