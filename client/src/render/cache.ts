/**
 * Imagens prontas do que não muda na zona. Copiar uma imagem custa bem menos
 * que redesenhar milhares de losangos (de 5,7 para 1,7 ms por quadro).
 */
import { TILE_ALTURA, TILE_LARGURA, bloqueado, tileEm, type Tile, type Zona } from '@jogo/shared';
import { OBSTACULOS, desenharChao, type Ctx } from './desenho';
import { paraTela } from './iso';

function novaTela(largura: number, altura: number): [HTMLCanvasElement, Ctx] {
  const tela = document.createElement('canvas');
  tela.width = Math.ceil(largura);
  tela.height = Math.ceil(altura);
  return [tela, tela.getContext('2d')!];
}

/** Só a zona atual fica guardada, para não acumular memória. */
let chao: { zona: Zona; tela: HTMLCanvasElement } | null = null;

/** Copia a parte visível do chão. (`x0`, `y0`) é o canto da vista, em pixels do mundo. */
export function copiarChao(ctx: Ctx, zona: Zona, x0: number, y0: number, largura: number, altura: number) {
  const origemX = (zona.altura * TILE_LARGURA) / 2;
  const origemY = TILE_ALTURA;
  if (chao?.zona !== zona) {
    const [tela, c] = novaTela(
      ((zona.largura + zona.altura) * TILE_LARGURA) / 2, ((zona.largura + zona.altura) * TILE_ALTURA) / 2 + TILE_ALTURA,
    );
    c.translate(origemX, origemY);
    for (let j = 0; j < zona.altura; j++)
      for (let i = 0; i < zona.largura; i++) {
        const p = paraTela(i, j);
        desenharChao(c, tileEm(zona, i, j), p.x, p.y, i, j);
      }
    chao = { zona, tela };
  }
  const { tela } = chao;
  // Recorte limitado à imagem: fora dela não há o que copiar.
  const sx = Math.max(0, x0 + origemX);
  const sy = Math.max(0, y0 + origemY);
  const w = Math.min(tela.width, x0 + origemX + largura) - sx;
  const h = Math.min(tela.height, y0 + origemY + altura) - sy;
  if (w > 0 && h > 0) ctx.drawImage(tela, sx, sy, w, h, sx - origemX, sy - origemY, w, h);
}

const SPRITE = { largura: 72, altura: 90, x: 36, y: 70 };
const sprites = new Map<string, HTMLCanvasElement>();

export function copiarObstaculo(ctx: Ctx, tile: Tile, cx: number, cy: number, escala: number) {
  const chave = `${tile}@${escala}`;
  let tela = sprites.get(chave);
  if (!tela) {
    const [nova, c] = novaTela(SPRITE.largura * escala, SPRITE.altura * escala);
    c.scale(escala, escala);
    OBSTACULOS[tile]!(c, SPRITE.x, SPRITE.y);
    sprites.set(chave, (tela = nova));
  }
  ctx.drawImage(tela, cx - SPRITE.x, cy - SPRITE.y, tela.width / escala, tela.height / escala);
}

let mapa: { zona: Zona; tela: HTMLCanvasElement } | null = null;

export function copiarMapa(ctx: Ctx, zona: Zona) {
  if (mapa?.zona !== zona) {
    const [tela, c] = novaTela(ctx.canvas.width, ctx.canvas.height);
    const e = tela.width / zona.largura;
    for (let j = 0; j < zona.altura; j++)
      for (let i = 0; i < zona.largura; i++) {
        const t = tileEm(zona, i, j);
        c.fillStyle = t === 'agua' ? '#2a5f7d' : t === 'vazio' ? '#0c0a0d' : bloqueado(zona, i, j) ? '#1b181c' : t === 'terra' ? '#6b5a48' : '#4d4742';
        c.fillRect(i * e, j * e, e + 0.5, e + 0.5);
      }
    mapa = { zona, tela };
  }
  ctx.drawImage(mapa.tela, 0, 0);
}
