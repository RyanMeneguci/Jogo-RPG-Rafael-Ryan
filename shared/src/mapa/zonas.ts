/**
 * Mapas definidos em código, idênticos no servidor (colisão) e no cliente (desenho).
 * A coordenada inteira (i, j) é o centro do tile.
 */
import type { IdCriatura } from '../criaturas';

export type Tile =
  | 'grama' | 'pedra' | 'terra' | 'agua' | 'parede' | 'arvore'
  | 'cinza' | 'rocha' | 'tronco'
  | 'lodo' | 'neve' | 'gelo' | 'laje' | 'vazio';

export interface Portal {
  x: number;
  y: number;
  nome: string;
  destino: string;
  /** Onde o jogador aparece na zona de destino. */
  chegada: { x: number; y: number };
}

/** Ponto de nascimento de um bando de inimigos. */
export interface Ninho {
  x: number;
  y: number;
  nivel: number;
  bando: IdCriatura[];
  /** Bando de elite: mais forte e com saque melhor. */
  elite?: boolean;
  /** Segundos para renascer (padrão 25). Infinity = não renasce. */
  renascer?: number;
}

export type PapelNpc = 'mercador' | 'ferreiro' | 'curandeiro' | 'missoes' | 'leiloeiro' | 'masmorra';
export interface Npc {
  papel: PapelNpc;
  nome: string;
  titulo: string;
  fala: string;
  x: number;
  y: number;
}

export interface Zona {
  id: string;
  nome: string;
  largura: number;
  altura: number;
  tiles: Tile[];
  inicio: { x: number; y: number };
  /** Zona segura: sem combate, com recuperação rápida. */
  segura: boolean;
  portais: Portal[];
  ninhos: Ninho[];
  npcs: Npc[];
}

const BLOQUEADOS: ReadonlySet<Tile> = new Set(['agua', 'parede', 'arvore', 'rocha', 'tronco', 'vazio']);

export function tileEm(zona: Zona, i: number, j: number): Tile {
  if (i < 0 || j < 0 || i >= zona.largura || j >= zona.altura) return 'parede';
  return zona.tiles[j * zona.largura + i]!;
}

export function bloqueado(zona: Zona, i: number, j: number): boolean {
  return BLOQUEADOS.has(tileEm(zona, i, j));
}

/** Tiros passam por cima da água, mas não atravessam os outros obstáculos. */
export function barraTiro(zona: Zona, i: number, j: number): boolean {
  const t = tileEm(zona, i, j);
  return t !== 'agua' && BLOQUEADOS.has(t);
}

export function criarTela(largura: number, altura: number, base: Tile) {
  const tiles: Tile[] = new Array(largura * altura).fill(base);
  const pintar = (x0: number, y0: number, w: number, h: number, tile: Tile) => {
    for (let j = y0; j < y0 + h; j++)
      for (let i = x0; i < x0 + w; i++) tiles[j * largura + i] = tile;
  };
  return { tiles, pintar };
}

/** Cidade-hub: praça central, construções, lago e muralha com portões. */
function criarCidade(): Zona {
  const largura = 48;
  const altura = 48;
  const { tiles, pintar } = criarTela(largura, altura, 'grama');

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

  // Construções ao redor da praça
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

  return {
    id: 'cidade', nome: 'Brasalva', largura, altura, tiles, inicio: { x: 24, y: 26 }, segura: true, ninhos: [],
    npcs: [
      { papel: 'mercador', nome: 'Odila', titulo: 'Mercadora', x: 19, y: 19, fala: 'Compro o que você achou, vendo o que você precisa.' },
      { papel: 'ferreiro', nome: 'Bento', titulo: 'Ferreiro', x: 29, y: 19, fala: 'Lâmina cega mata o dono. Deixa eu ver isso.' },
      { papel: 'curandeiro', nome: 'Irmã Clara', titulo: 'Curandeira', x: 18, y: 28, fala: 'Sente-se. Ferida limpa não vira história triste.' },
      { papel: 'missoes', nome: 'Capitão Amaro', titulo: 'Mestre de missões', x: 28, y: 28, fala: 'A Vigília precisa de gente que volte viva.' },
      { papel: 'leiloeiro', nome: 'Tito', titulo: 'Leiloeiro', x: 24, y: 17, fala: 'Quem dá mais? Quem dá mais?' },
      { papel: 'masmorra', nome: 'Vésper', titulo: 'Guardiã do Abismo', x: 24, y: 30, fala: 'Lá embaixo, nenhuma sala é igual à última.' },
    ],
    portais: [{ x: 36, y: 24, nome: 'Campos de Cinza', destino: 'campos', chegada: { x: 7, y: 32 } }],
  };
}

interface ModeloCaca {
  id: string;
  nome: string;
  chao: Tile;
  /** Obstáculos espalhados: [tile, chance em %]. */
  obstaculos: [Tile, number][];
  semente: number;
  ninhos: Ninho[];
  portais: Portal[];
  ruinas: [number, number, number, number, Tile][];
}

/** Zona de caça 64×64: trilhas em cruz, clareiras nos bandos e perigo crescente a leste. */
function criarCaca(m: ModeloCaca): Zona {
  const largura = 64;
  const altura = 64;
  const { tiles, pintar } = criarTela(largura, altura, m.chao);
  const inicio = { x: 7, y: 32 };

  // Obstáculos determinísticos; clareiras em volta dos bandos, da chegada e dos portais.
  const clareiras = [inicio, ...m.ninhos, ...m.portais];
  for (let j = 0; j < altura; j++)
    for (let i = 0; i < largura; i++) {
      if (clareiras.some((c) => Math.hypot(c.x - i, c.y - j) < 4)) continue;
      // Embaralhamento inteiro: resultado idêntico em qualquer navegador e no servidor.
      let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + m.semente;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      let r = ((n ^ (n >>> 16)) >>> 0) % 100;
      for (const [tile, chance] of m.obstaculos) {
        if (r < chance) {
          tiles[j * largura + i] = tile;
          break;
        }
        r -= chance;
      }
    }

  // Trilhas principais e ruínas
  pintar(4, 31, 55, 2, 'terra');
  pintar(32, 6, 2, 52, 'terra');
  for (const [x, y, w, h, tile] of m.ruinas) pintar(x, y, w, h, tile);

  // Borda rochosa fecha o mapa
  pintar(0, 0, largura, 2, 'rocha');
  pintar(0, altura - 2, largura, 2, 'rocha');
  pintar(0, 0, 2, altura, 'rocha');
  pintar(largura - 2, 0, 2, altura, 'rocha');

  return { id: m.id, nome: m.nome, largura, altura, tiles, inicio, segura: false, ninhos: m.ninhos, portais: m.portais, npcs: [] };
}

/** Todas as zonas de caça usam a mesma chegada a oeste e saída a leste. */
const OESTE = { x: 4, y: 32 };
const LESTE = { x: 58, y: 32 };
const CHEGADA_OESTE = { x: 7, y: 32 };
const CHEGADA_LESTE = { x: 55, y: 32 };
const RUINAS = (tile: Tile): ModeloCaca['ruinas'] => [
  [22, 24, 5, 1, tile], [22, 24, 1, 4, tile], [44, 36, 1, 5, tile], [44, 36, 4, 1, tile],
];

const CAMPOS = criarCaca({
  id: 'campos', nome: 'Campos de Cinza', chao: 'cinza', obstaculos: [['tronco', 5], ['rocha', 4]], semente: 0, ruinas: RUINAS('parede'),
  portais: [
    { ...OESTE, nome: 'Brasalva', destino: 'cidade', chegada: { x: 32, y: 24 } },
    { ...LESTE, nome: 'Brejo Fundo', destino: 'brejo', chegada: CHEGADA_OESTE },
  ],
  ninhos: [
    { x: 17, y: 32, nivel: 1, bando: ['cinzento', 'cinzento'] },
    { x: 16, y: 20, nivel: 1, bando: ['cinzento', 'cinzento', 'cinzento'] },
    { x: 16, y: 45, nivel: 1, bando: ['cinzento', 'arqueiro'] },
    { x: 28, y: 36, nivel: 1, bando: ['cinzento', 'cinzento', 'arqueiro'] },
    { x: 27, y: 14, nivel: 2, bando: ['cuspidor', 'cuspidor'] },
    { x: 29, y: 52, nivel: 2, bando: ['cinzento', 'cinzento', 'cuspidor'] },
    { x: 38, y: 25, nivel: 3, bando: ['brutamontes', 'cinzento'] },
    { x: 41, y: 44, nivel: 3, bando: ['arqueiro', 'arqueiro', 'cinzento'] },
    { x: 43, y: 11, nivel: 4, bando: ['cinzento', 'cinzento', 'cinzento', 'arqueiro'] },
    { x: 53, y: 53, nivel: 5, bando: ['rei_cinza', 'arqueiro', 'arqueiro'], renascer: 120 },
    { x: 50, y: 27, nivel: 4, bando: ['brutamontes', 'cuspidor', 'cuspidor'] },
    { x: 55, y: 16, nivel: 5, bando: ['brutamontes', 'arqueiro', 'cuspidor', 'cinzento'] },
  ],
});

const BREJO = criarCaca({
  id: 'brejo', nome: 'Brejo Fundo', chao: 'lodo', obstaculos: [['agua', 7], ['arvore', 5]], semente: 77, ruinas: RUINAS('agua'),
  portais: [
    { ...OESTE, nome: 'Campos de Cinza', destino: 'campos', chegada: CHEGADA_LESTE },
    { ...LESTE, nome: 'Geleira Alta', destino: 'geleira', chegada: CHEGADA_OESTE },
  ],
  ninhos: [
    { x: 17, y: 30, nivel: 6, bando: ['afogado', 'afogado'] },
    { x: 16, y: 18, nivel: 6, bando: ['aranha', 'aranha', 'aranha'] },
    { x: 16, y: 46, nivel: 7, bando: ['afogado', 'cuspidor', 'cuspidor'] },
    { x: 28, y: 38, nivel: 8, bando: ['aranha', 'aranha', 'afogado'] },
    { x: 27, y: 14, nivel: 8, bando: ['afogado', 'afogado', 'arqueiro'] },
    { x: 29, y: 53, nivel: 9, bando: ['brutamontes', 'cuspidor'] },
    { x: 39, y: 25, nivel: 9, bando: ['aranha', 'aranha', 'cuspidor', 'cuspidor'] },
    { x: 41, y: 46, nivel: 10, bando: ['afogado', 'afogado'], elite: true, renascer: 60 },
    { x: 43, y: 11, nivel: 11, bando: ['brutamontes', 'afogado', 'cuspidor'] },
    { x: 53, y: 53, nivel: 13, bando: ['mae_brejo', 'cuspidor', 'cuspidor'], renascer: 120 },
    { x: 50, y: 38, nivel: 12, bando: ['aranha', 'aranha', 'aranha', 'afogado'] },
    { x: 55, y: 16, nivel: 12, bando: ['brutamontes', 'brutamontes', 'cuspidor'] },
  ],
});

const GELEIRA = criarCaca({
  id: 'geleira', nome: 'Geleira Alta', chao: 'neve', obstaculos: [['gelo', 6], ['rocha', 5], ['tronco', 2]], semente: 991, ruinas: RUINAS('parede'),
  portais: [{ ...OESTE, nome: 'Brejo Fundo', destino: 'brejo', chegada: CHEGADA_LESTE }],
  ninhos: [
    { x: 17, y: 30, nivel: 14, bando: ['lobo_gelo', 'lobo_gelo'] },
    { x: 16, y: 18, nivel: 14, bando: ['lobo_gelo', 'lobo_gelo', 'xama'] },
    { x: 16, y: 46, nivel: 15, bando: ['arqueiro', 'arqueiro', 'brutamontes'] },
    { x: 28, y: 38, nivel: 16, bando: ['xama', 'xama', 'lobo_gelo'] },
    { x: 27, y: 14, nivel: 17, bando: ['lobo_gelo', 'lobo_gelo', 'lobo_gelo', 'lobo_gelo'] },
    { x: 29, y: 53, nivel: 18, bando: ['brutamontes', 'xama'] },
    { x: 39, y: 25, nivel: 19, bando: ['xama', 'arqueiro', 'arqueiro', 'lobo_gelo'] },
    { x: 41, y: 46, nivel: 20, bando: ['lobo_gelo', 'lobo_gelo', 'xama'], elite: true, renascer: 60 },
    { x: 43, y: 11, nivel: 21, bando: ['brutamontes', 'brutamontes', 'xama'] },
    { x: 53, y: 53, nivel: 24, bando: ['senhor_gelo', 'xama', 'xama'], renascer: 120 },
    { x: 52, y: 32, nivel: 22, bando: ['lobo_gelo', 'lobo_gelo', 'xama', 'brutamontes'] },
    { x: 55, y: 16, nivel: 23, bando: ['brutamontes', 'brutamontes', 'xama', 'xama'] },
  ],
});

export const ZONAS: Record<string, Zona> = { cidade: criarCidade(), campos: CAMPOS, brejo: BREJO, geleira: GELEIRA };
