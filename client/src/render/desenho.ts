/** Arte procedural: tudo é desenhado com formas, sem arquivos de imagem. */
import { CLASSES, TILE_ALTURA, TILE_LARGURA, type IdClasse, type Tile } from '@jogo/shared';

type Ctx = CanvasRenderingContext2D;

const CHAO: Record<Tile, [string, string]> = {
  grama: ['#33452b', '#374a2e'],
  pedra: ['#55525a', '#5b5861'],
  terra: ['#5a4634', '#604b37'],
  agua: ['#1f4a63', '#22506b'],
  parede: ['#2a262b', '#2a262b'],
  arvore: ['#33452b', '#374a2e'],
};

function poligono(ctx: Ctx, cor: string, pontos: number[]) {
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.moveTo(pontos[0]!, pontos[1]!);
  for (let i = 2; i < pontos.length; i += 2) ctx.lineTo(pontos[i]!, pontos[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

export function desenharChao(ctx: Ctx, tile: Tile, cx: number, cy: number, i: number, j: number) {
  const w = TILE_LARGURA / 2 + 0.5;
  const h = TILE_ALTURA / 2 + 0.5;
  poligono(ctx, CHAO[tile][(i * 7 + j * 3) % 5 === 0 ? 1 : 0], [cx, cy - h, cx + w, cy, cx, cy + h, cx - w, cy]);
}

export function desenharParede(ctx: Ctx, cx: number, cy: number) {
  const w = TILE_LARGURA / 2;
  const h = TILE_ALTURA / 2;
  const a = 34;
  poligono(ctx, '#4a434b', [cx - w, cy, cx, cy + h, cx, cy + h - a, cx - w, cy - a]);
  poligono(ctx, '#38323a', [cx + w, cy, cx, cy + h, cx, cy + h - a, cx + w, cy - a]);
  poligono(ctx, '#6a626c', [cx, cy - h - a, cx + w, cy - a, cx, cy + h - a, cx - w, cy - a]);
}

export function desenharArvore(ctx: Ctx, cx: number, cy: number) {
  ctx.fillStyle = '#3b2a1e';
  ctx.fillRect(cx - 3, cy - 18, 6, 20);
  poligono(ctx, '#254028', [cx, cy - 58, cx + 18, cy - 26, cx - 18, cy - 26]);
  poligono(ctx, '#2e4d2f', [cx, cy - 46, cx + 22, cy - 12, cx - 22, cy - 12]);
}

export function desenharPersonagem(
  ctx: Ctx, cx: number, cy: number, classe: IdClasse, nome: string, proprio: boolean, passo: number,
) {
  const { cor } = CLASSES[classe];
  const salto = passo ? Math.abs(Math.sin(passo)) * 3 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  const y = cy - salto;
  poligono(ctx, cor, [cx - 10, y - 4, cx + 10, y - 4, cx + 7, y - 27, cx - 7, y - 27]);
  ctx.fillStyle = '#d9b08c';
  ctx.beginPath();
  ctx.arc(cx, y - 33, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#000';
  ctx.strokeText(nome, cx, y - 46);
  ctx.fillStyle = proprio ? '#ffe28a' : '#e8e4da';
  ctx.fillText(nome, cx, y - 46);
}
