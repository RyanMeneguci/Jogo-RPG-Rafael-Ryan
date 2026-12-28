/** Arte procedural: tudo é desenhado com formas, sem arquivos de imagem. */
import {
  CLASSES, CRIATURAS, RARIDADES, TILE_ALTURA, TILE_LARGURA, type IdClasse, type IdCriatura, type Item, type Npc,
  type PapelNpc, type Status, type Tile, type TipoDano,
} from '@jogo/shared';

export type Ctx = CanvasRenderingContext2D;

export const COR_DANO: Record<TipoDano, string> = {
  fisico: '#f0e6d2', fogo: '#ff8a3c', gelo: '#8fdcff', raio: '#ffe96b',
  veneno: '#9be05a', sagrado: '#ffe9a8', sombra: '#c98bff', nenhum: '#d8b35a',
};

const CHAO: Record<Tile, [string, string]> = {
  grama: ['#33452b', '#374a2e'],
  pedra: ['#55525a', '#5b5861'],
  terra: ['#5a4634', '#604b37'],
  agua: ['#1f4a63', '#22506b'],
  parede: ['#2a262b', '#2a262b'],
  arvore: ['#33452b', '#374a2e'],
  cinza: ['#3b3638', '#403b3c'],
  rocha: ['#3b3638', '#403b3c'],
  tronco: ['#3b3638', '#403b3c'],
  lodo: ['#2f3a2c', '#34402f'],
  neve: ['#8c9aa8', '#96a4b1'],
  gelo: ['#8c9aa8', '#96a4b1'],
  laje: ['#2f2c36', '#35313d'],
  vazio: ['#0c0a0d', '#0c0a0d'],
};

export function poligono(ctx: Ctx, cor: string, pontos: number[]) {
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.moveTo(pontos[0]!, pontos[1]!);
  for (let i = 2; i < pontos.length; i += 2) ctx.lineTo(pontos[i]!, pontos[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

function elipse(ctx: Ctx, cor: string, x: number, y: number, rx: number, ry: number) {
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function desenharChao(ctx: Ctx, tile: Tile, cx: number, cy: number, i: number, j: number) {
  const w = TILE_LARGURA / 2 + 0.5;
  const h = TILE_ALTURA / 2 + 0.5;
  poligono(ctx, CHAO[tile][(i * 7 + j * 3) % 5 === 0 ? 1 : 0], [cx, cy - h, cx + w, cy, cx, cy + h, cx - w, cy]);
}

function desenharParede(ctx: Ctx, cx: number, cy: number) {
  const w = TILE_LARGURA / 2;
  const h = TILE_ALTURA / 2;
  const a = 34;
  poligono(ctx, '#4a434b', [cx - w, cy, cx, cy + h, cx, cy + h - a, cx - w, cy - a]);
  poligono(ctx, '#38323a', [cx + w, cy, cx, cy + h, cx, cy + h - a, cx + w, cy - a]);
  poligono(ctx, '#6a626c', [cx, cy - h - a, cx + w, cy - a, cx, cy + h - a, cx - w, cy - a]);
}

function desenharArvore(ctx: Ctx, cx: number, cy: number) {
  ctx.fillStyle = '#3b2a1e';
  ctx.fillRect(cx - 3, cy - 18, 6, 20);
  poligono(ctx, '#254028', [cx, cy - 58, cx + 18, cy - 26, cx - 18, cy - 26]);
  poligono(ctx, '#2e4d2f', [cx, cy - 46, cx + 22, cy - 12, cx - 22, cy - 12]);
}

function desenharRocha(ctx: Ctx, cx: number, cy: number) {
  poligono(ctx, '#4d474b', [cx - 25, cy + 3, cx - 15, cy - 20, cx + 2, cy - 27, cx + 6, cy + 11]);
  poligono(ctx, '#353035', [cx + 6, cy + 11, cx + 2, cy - 27, cx + 19, cy - 13, cx + 26, cy + 2]);
}

/** Árvore queimada, com brasa na ponta. */
function desenharTronco(ctx: Ctx, cx: number, cy: number) {
  poligono(ctx, '#1c1718', [cx - 6, cy + 3, cx + 6, cy + 3, cx + 2, cy - 46, cx - 2, cy - 44]);
  ctx.strokeStyle = '#1c1718';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx + 15, cy - 38);
  ctx.moveTo(cx, cy - 30);
  ctx.lineTo(cx - 13, cy - 44);
  ctx.stroke();
  ctx.fillStyle = '#c8552a';
  ctx.fillRect(cx - 1, cy - 47, 2, 3);
}

function desenharGelo(ctx: Ctx, cx: number, cy: number) {
  poligono(ctx, '#bfe2f2', [cx - 16, cy + 3, cx - 9, cy - 34, cx + 1, cy + 7]);
  poligono(ctx, '#8fc0da', [cx - 3, cy + 8, cx + 7, cy - 44, cx + 17, cy + 2]);
}

/** Obstáculos que têm altura e entram na ordenação por profundidade. */
export const OBSTACULOS: Partial<Record<Tile, (ctx: Ctx, cx: number, cy: number) => void>> = {
  parede: desenharParede, arvore: desenharArvore, rocha: desenharRocha, tronco: desenharTronco, gelo: desenharGelo,
};

export function desenharPortal(ctx: Ctx, cx: number, cy: number, nome: string, agora: number) {
  const pulso = Math.sin(agora / 350) * 2;
  elipse(ctx, 'rgba(150,90,220,.35)', cx, cy, 30 + pulso, 15 + pulso / 2);
  elipse(ctx, 'rgba(120,60,200,.75)', cx, cy - 32, 17 + pulso, 32);
  elipse(ctx, 'rgba(215,180,255,.8)', cx, cy - 32, 8 + pulso, 20);
  rotulo(ctx, nome, cx, cy - 72, '#d9b8ff');
}

export function rotulo(ctx: Ctx, texto: string, x: number, y: number, cor: string, tamanho = 12) {
  ctx.font = `${tamanho}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#000';
  ctx.strokeText(texto, x, y);
  ctx.fillStyle = cor;
  ctx.fillText(texto, x, y);
}

export function barraVida(ctx: Ctx, x: number, y: number, fracao: number, cor: string) {
  ctx.fillStyle = '#000b';
  ctx.fillRect(x - 18, y, 36, 5);
  ctx.fillStyle = cor;
  ctx.fillRect(x - 17, y + 1, 34 * Math.max(0, Math.min(1, fracao)), 3);
}

/** Cores que aparecem sobre quem está com um efeito. */
const COR_STATUS: Partial<Record<Status, string>> = {
  veneno: '#7ed348', congelamento: '#8fdcff', atordoamento: '#ffe96b', sangramento: '#d33434', queimadura: '#ff8a3c',
  lentidao: '#6fa3c8', fortalecido: '#ff5a3c', protegido: '#7fb8ff', regeneracao: '#5fe08a', enfraquecido: '#a06fc0',
  agonia: '#b04fd0', imbuido: '#9be05a', invulneravel: '#fff2b0',
};

/** Anel no chão e pontos acima da cabeça indicando os efeitos ativos. */
export function desenharStatus(ctx: Ctx, cx: number, cy: number, topo: number, status: Status[], agora: number) {
  const visiveis = status.filter((s) => COR_STATUS[s]);
  visiveis.forEach((s, k) =>
    elipse(ctx, COR_STATUS[s]!, cx + (k - (visiveis.length - 1) / 2) * 8, topo + Math.sin(agora / 200 + k) * 1.5, 3, 3));
  if (status.includes('protegido') || status.includes('invulneravel')) {
    ctx.strokeStyle = status.includes('invulneravel') ? '#fff2b0' : '#7fb8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 18, 17, 27, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (status.includes('congelamento')) {
    ctx.globalAlpha = 0.45;
    poligono(ctx, '#aee6ff', [cx, cy - 44, cx + 16, cy - 18, cx + 11, cy + 4, cx - 11, cy + 4, cx - 16, cy - 18]);
    ctx.globalAlpha = 1;
  }
}

function quadrupede(ctx: Ctx, cor: string, cx: number, y: number, s: number) {
  ctx.fillStyle = cor;
  ctx.fillRect(cx - 13 * s, y - 16 * s, 24 * s, 10 * s);
  for (const dx of [-12, -6, 4, 9]) ctx.fillRect(cx + dx * s, y - 8 * s, 3 * s, 8 * s);
  poligono(ctx, cor, [cx + 8 * s, y - 20 * s, cx + 20 * s, y - 14 * s, cx + 9 * s, y - 8 * s]);
  poligono(ctx, cor, [cx + 8 * s, y - 18 * s, cx + 10 * s, y - 26 * s, cx + 14 * s, y - 18 * s]);
}

export function desenharCriatura(ctx: Ctx, cx: number, cy: number, especie: IdCriatura, passo: number) {
  const { cor, tamanho: s } = CRIATURAS[especie];
  elipse(ctx, 'rgba(0,0,0,.4)', cx, cy, 13 * s, 6 * s);
  const y = cy - (passo ? Math.abs(Math.sin(passo)) * 3 : 0);
  const olhos = (altura: number, corOlho: string) => {
    ctx.fillStyle = corOlho;
    ctx.fillRect(cx - 4 * s, y - altura * s, 2.5 * s, 2.5 * s);
    ctx.fillRect(cx + 1.5 * s, y - altura * s, 2.5 * s, 2.5 * s);
  };
  switch (especie) {
    case 'lobo':
    case 'lobo_gelo':
      return quadrupede(ctx, cor, cx, y, s);
    case 'aranha':
    case 'mae_brejo':
      ctx.strokeStyle = cor;
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      for (const lado of [-1, 1])
        for (let k = 0; k < 4; k++) {
          ctx.moveTo(cx, y - 12 * s);
          ctx.lineTo(cx + lado * (15 + k * 2) * s, y - (24 - k * 5) * s);
          ctx.lineTo(cx + lado * (20 + k * 2) * s, y - (4 - k * 2) * s);
        }
      ctx.stroke();
      elipse(ctx, cor, cx, y - 14 * s, 11 * s, 9 * s);
      elipse(ctx, cor, cx, y - 24 * s, 6 * s, 5 * s);
      return olhos(26, '#c6ff6a');
    case 'cuspidor':
      elipse(ctx, cor, cx, y - 12 * s, 16 * s, 13 * s);
      elipse(ctx, '#c9e07a', cx, y - 7 * s, 9 * s, 5 * s);
      return olhos(20, '#ffef7a');
    case 'diabrete':
      poligono(ctx, '#7a2418', [cx - 8 * s, y - 22 * s, cx - 24 * s, y - 34 * s, cx - 14 * s, y - 12 * s]);
      poligono(ctx, '#7a2418', [cx + 8 * s, y - 22 * s, cx + 24 * s, y - 34 * s, cx + 14 * s, y - 12 * s]);
      break;
    case 'brutamontes':
    case 'golem':
      ctx.fillStyle = cor;
      ctx.fillRect(cx - 17 * s, y - 26 * s, 7 * s, 20 * s);
      ctx.fillRect(cx + 10 * s, y - 26 * s, 7 * s, 20 * s);
      break;
  }
  // Corpo humanoide encurvado
  poligono(ctx, cor, [cx - 10 * s, y - 3, cx + 10 * s, y - 3, cx + 9 * s, y - 27 * s, cx - 9 * s, y - 27 * s]);
  elipse(ctx, cor, cx, y - 32 * s, 7 * s, 7 * s);
  olhos(34, especie === 'esqueleto' || especie === 'golem' ? '#7fd6c2' : '#ff5a2a');
  if (especie === 'rei_cinza' || especie === 'senhor_gelo') {
    // Coroa
    const c = especie === 'rei_cinza' ? '#d8b35a' : '#dff4ff';
    poligono(ctx, c, [cx - 7 * s, y - 36 * s, cx - 8 * s, y - 46 * s, cx - 3 * s, y - 40 * s, cx, y - 48 * s, cx + 3 * s, y - 40 * s, cx + 8 * s, y - 46 * s, cx + 7 * s, y - 36 * s]);
  }
  if (especie === 'xama') {
    ctx.fillStyle = '#4b3a2c';
    ctx.fillRect(cx + 11, y - 40, 3, 38);
    elipse(ctx, '#9fe0ff', cx + 12.5, y - 43, 5, 5);
  }
  if (especie === 'arqueiro') {
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + 9, y - 18, 12, -1.2, 1.2);
    ctx.stroke();
  }
}

export function desenharPersonagem(ctx: Ctx, cx: number, cy: number, classe: IdClasse, status: Status[], passo: number) {
  const { cor } = CLASSES[classe];
  const y = cy - (passo ? Math.abs(Math.sin(passo)) * 3 : 0);
  elipse(ctx, 'rgba(0,0,0,.4)', cx, cy, 13, 6);
  if (status.includes('furtivo')) ctx.globalAlpha = 0.35;
  if (status.includes('lobo')) quadrupede(ctx, '#7f8c6a', cx, y, 1.2);
  else if (status.includes('urso')) {
    elipse(ctx, '#5c4430', cx, y - 18, 17, 19);
    elipse(ctx, '#6b5038', cx, y - 39, 10, 9);
    elipse(ctx, '#5c4430', cx - 8, y - 47, 4, 4);
    elipse(ctx, '#5c4430', cx + 8, y - 47, 4, 4);
  } else {
    poligono(ctx, cor, [cx - 10, y - 4, cx + 10, y - 4, cx + 7, y - 27, cx - 7, y - 27]);
    elipse(ctx, '#d9b08c', cx, y - 33, 7, 7);
  }
  ctx.globalAlpha = 1;
}

const COR_NPC: Record<PapelNpc, [corpo: string, sinal: string]> = {
  mercador: ['#a8743a', '¤'], ferreiro: ['#6b5a52', '⚒'], curandeiro: ['#d8d2c4', '✚'], missoes: ['#44608a', '!'],
  leiloeiro: ['#8a3f5a', '⚖'], masmorra: ['#4a3570', '▼'],
};

export function desenharNpc(ctx: Ctx, cx: number, cy: number, npc: Npc, agora: number) {
  const [cor, sinal] = COR_NPC[npc.papel];
  elipse(ctx, 'rgba(0,0,0,.4)', cx, cy, 13, 6);
  poligono(ctx, cor, [cx - 11, cy - 2, cx + 11, cy - 2, cx + 7, cy - 28, cx - 7, cy - 28]);
  elipse(ctx, '#d9b08c', cx, cy - 34, 7, 7);
  poligono(ctx, cor, [cx - 8, cy - 35, cx + 8, cy - 35, cx, cy - 46]);
  rotulo(ctx, sinal, cx, cy - 68 + Math.sin(agora / 400) * 2, '#ffe28a', 18);
  rotulo(ctx, npc.nome, cx, cy - 52, '#ffe9b8');
}

/** Item no chão: feixe para os raros e etiqueta com o nome. */
export function desenharSaque(ctx: Ctx, cx: number, cy: number, item: Item, agora: number) {
  const { cor } = RARIDADES[item.raridade];
  if (item.raridade !== 'comum' && item.raridade !== 'magico') {
    ctx.globalAlpha = 0.35 + Math.sin(agora / 250) * 0.1;
    const g = ctx.createLinearGradient(0, cy - 120, 0, cy);
    g.addColorStop(0, 'transparent');
    g.addColorStop(1, cor);
    ctx.fillStyle = g;
    ctx.fillRect(cx - 4, cy - 120, 8, 120);
    ctx.globalAlpha = 1;
  }
  poligono(ctx, cor, [cx, cy - 6, cx + 7, cy, cx, cy + 4, cx - 7, cy]);
  rotulo(ctx, item.nome, cx, cy - 10, cor, 11);
}
