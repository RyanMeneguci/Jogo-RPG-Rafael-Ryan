/**
 * Mapas definidos em código, idênticos no servidor (colisão) e no cliente (desenho).
 * A coordenada inteira (i, j) é o centro do tile.
 */
export type Tile = 'grama' | 'pedra' | 'terra' | 'agua' | 'parede' | 'arvore';

export interface Zona {
  id: string;
  nome: string;
  largura: number;
  altura: number;
  tiles: Tile[];
  inicio: { x: number; y: number };
}

const BLOQUEADOS: ReadonlySet<Tile> = new Set(['agua', 'parede', 'arvore']);

export function tileEm(zona: Zona, i: number, j: number): Tile {
  if (i < 0 || j < 0 || i >= zona.largura || j >= zona.altura) return 'parede';
  return zona.tiles[j * zona.largura + i]!;
}

export function bloqueado(zona: Zona, i: number, j: number): boolean {
  return BLOQUEADOS.has(tileEm(zona, i, j));
}

/** Cidade-hub: praça central, quatro construções, lago e muralha com portões. */
function criarCidade(): Zona {
  const largura = 48;
  const altura = 48;
  const tiles: Tile[] = new Array(largura * altura).fill('grama');
  const pintar = (x0: number, y0: number, w: number, h: number, tile: Tile) => {
    for (let j = y0; j < y0 + h; j++)
      for (let i = x0; i < x0 + w; i++) tiles[j * largura + i] = tile;
  };

  // Ruas em cruz e praça central
  pintar(22, 0, 4, altura, 'terra');
  pintar(0, 22, largura, 4, 'terra');
  pintar(16, 16, 16, 16, 'pedra');

  // Muralha externa com quatro portões
  pintar(1, 1, 46, 1, 'parede');
  pintar(1, 46, 46, 1, 'parede');
  pintar(1, 1, 1, 46, 'parede');
  pintar(46, 1, 1, 46, 'parede');
  pintar(22, 1, 4, 1, 'terra');
  pintar(22, 46, 4, 1, 'terra');
  pintar(1, 22, 1, 4, 'terra');
  pintar(46, 22, 1, 4, 'terra');

  // Construções (futuros mercador, ferreiro, curandeiro e mestre de missões)
  pintar(9, 9, 6, 5, 'parede');
  pintar(33, 9, 6, 5, 'parede');
  pintar(9, 34, 6, 5, 'parede');
  pintar(33, 34, 5, 4, 'agua');

  // Fonte da praça
  pintar(23, 19, 2, 2, 'agua');

  // Árvores espalhadas de forma determinística, só sobre a grama
  for (let j = 3; j < altura - 3; j++)
    for (let i = 3; i < largura - 3; i++)
      if (tiles[j * largura + i] === 'grama' && (i * 73 + j * 151 + i * j) % 17 === 0)
        tiles[j * largura + i] = 'arvore';

  return { id: 'cidade', nome: 'Brasalva', largura, altura, tiles, inicio: { x: 24, y: 26 } };
}

export const ZONAS: Record<string, Zona> = { cidade: criarCidade() };
