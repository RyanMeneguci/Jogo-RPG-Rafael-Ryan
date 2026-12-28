import type { Zona } from '@jogo/shared';
import { copiarMapa } from './cache';
import type { Ator } from './cena';

const COR = { jogador: '#6ec6ff', monstro: '#e0483a', aliado: '#5fe08a' };

export function desenharMinimapa(ctx: CanvasRenderingContext2D, zona: Zona, atores: Ator[]) {
  const e = ctx.canvas.width / zona.largura;
  copiarMapa(ctx, zona);
  const ponto = (x: number, y: number, cor: string, t: number) => {
    ctx.fillStyle = cor;
    ctx.fillRect(x * e - t / 2, y * e - t / 2, t, t);
  };
  for (const p of zona.portais) ponto(p.x, p.y, '#c08bff', 8);
  for (const n of zona.npcs) ponto(n.x, n.y, '#ffd27a', 5);
  // O próprio jogador por último, para nunca ficar escondido.
  for (const a of atores) if (!a.proprio && a.vida > 0) ponto(a.x, a.y, COR[a.papel], a.papel === 'jogador' ? 5 : 4);
  for (const a of atores) if (a.proprio) ponto(a.x, a.y, '#ffe28a', 6);
}
