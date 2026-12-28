/**
 * Masmorras procedurais. O id da zona carrega a semente e o nível
 * ("masmorra:1234:10"), então servidor e cliente geram o mesmo mapa sem trafegá-lo.
 */
import type { IdCriatura } from '../criaturas';
import { ZONAS, criarTela, type Ninho, type Zona } from './zonas';

/** Gerador pseudoaleatório determinístico (mulberry32). */
export function semeado(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Sala {
  x: number;
  y: number;
  w: number;
  h: number;
}

const TAMANHO = 64;
const BANDOS: IdCriatura[][] = [
  ['cinzento', 'cinzento', 'arqueiro'], ['brutamontes', 'cuspidor'], ['aranha', 'aranha', 'aranha'],
  ['afogado', 'afogado', 'xama'], ['lobo_gelo', 'lobo_gelo', 'xama'], ['arqueiro', 'arqueiro', 'brutamontes'],
];
const CHEFES: IdCriatura[] = ['rei_cinza', 'mae_brejo', 'senhor_gelo'];

export const idMasmorra = (semente: number, nivel: number) => `masmorra:${semente}:${nivel}`;
export const ehMasmorra = (id: string) => id.startsWith('masmorra:');

export function gerarMasmorra(semente: number, nivel: number): Zona {
  const acaso = semeado(semente);
  const entre = (a: number, b: number) => a + Math.floor(acaso() * (b - a + 1));
  const { tiles, pintar } = criarTela(TAMANHO, TAMANHO, 'vazio');

  // Salas que não se tocam. Com 64×64 sempre cabem ao menos 6 das 9 desejadas.
  const salas: Sala[] = [];
  for (let k = 0; k < 400 && salas.length < 9; k++) {
    const w = entre(8, 13);
    const h = entre(8, 13);
    const s = { x: entre(2, TAMANHO - w - 3), y: entre(2, TAMANHO - h - 3), w, h };
    if (salas.every((o) => s.x > o.x + o.w + 2 || o.x > s.x + s.w + 2 || s.y > o.y + o.h + 2 || o.y > s.y + s.h + 2)) salas.push(s);
  }
  const centro = (s: Sala) => ({ x: s.x + Math.floor(s.w / 2), y: s.y + Math.floor(s.h / 2) });

  // Visita sempre a sala mais próxima: corredores curtos, com o chefe no fim do percurso.
  const ordem = [salas.shift()!];
  while (salas.length) {
    const c = centro(ordem.at(-1)!);
    salas.sort((a, b) => Math.hypot(centro(a).x - c.x, centro(a).y - c.y) - Math.hypot(centro(b).x - c.x, centro(b).y - c.y));
    ordem.push(salas.shift()!);
  }
  for (const s of ordem) pintar(s.x, s.y, s.w, s.h, 'laje');
  for (let k = 1; k < ordem.length; k++) {
    const a = centro(ordem[k - 1]!);
    const b = centro(ordem[k]!);
    // Corredor em L com 3 de largura
    pintar(Math.min(a.x, b.x) - 1, a.y - 1, Math.abs(a.x - b.x) + 3, 3, 'laje');
    pintar(b.x - 1, Math.min(a.y, b.y) - 1, 3, Math.abs(a.y - b.y) + 3, 'laje');
  }
  // Pilares nas salas do meio, longe do centro e das passagens
  for (const s of ordem.slice(1, -1)) {
    if (acaso() < 0.5) continue;
    for (const [i, j] of [[s.x + 2, s.y + 2], [s.x + s.w - 3, s.y + s.h - 3]] as const) tiles[j * TAMANHO + i] = 'rocha';
  }
  // Parede só onde encosta no chão; o resto é escuridão
  const chao = (i: number, j: number) => tiles[j * TAMANHO + i] === 'laje' || tiles[j * TAMANHO + i] === 'rocha';
  for (let j = 1; j < TAMANHO - 1; j++)
    for (let i = 1; i < TAMANHO - 1; i++) {
      if (tiles[j * TAMANHO + i] !== 'vazio') continue;
      if ([-1, 0, 1].some((dj) => [-1, 0, 1].some((di) => chao(i + di, j + dj)))) tiles[j * TAMANHO + i] = 'parede';
    }

  const desafio = Math.floor(ordem.length / 2);
  const ninhos: Ninho[] = ordem.slice(1).map((s, k): Ninho => {
    const base = { ...centro(s), nivel, renascer: Infinity };
    if (k === ordem.length - 2) return { ...base, bando: [CHEFES[entre(0, 2)]!] };
    // Sala de desafio: um bando inteiro de elite
    if (k + 1 === desafio) return { ...base, bando: BANDOS[entre(0, BANDOS.length - 1)]!, elite: true };
    return { ...base, bando: [...BANDOS[entre(0, BANDOS.length - 1)]!, ...BANDOS[entre(0, BANDOS.length - 1)]!.slice(0, 1)] };
  });

  const inicio = centro(ordem[0]!);
  const ultima = ordem.at(-1)!;
  const saida = { nome: 'Sair', destino: 'cidade', chegada: { x: 24, y: 27 } };
  return {
    id: idMasmorra(semente, nivel), nome: `Abismo, nível ${nivel}`, largura: TAMANHO, altura: TAMANHO, tiles, inicio,
    segura: false, npcs: [], ninhos,
    portais: [
      { ...saida, x: ordem[0]!.x + 1, y: ordem[0]!.y + 1 },
      { ...saida, x: ultima.x + ultima.w - 2, y: ultima.y + ultima.h - 2 },
    ],
  };
}

let ultima: Zona | null = null;

/** Zona fixa ou masmorra pelo id; null se não existir. */
export function obterZona(id: string): Zona | null {
  if (Object.hasOwn(ZONAS, id)) return ZONAS[id]!;
  if (ultima?.id === id) return ultima;
  const m = /^masmorra:(\d{1,10}):(\d{1,3})$/.exec(id);
  return m ? (ultima = gerarMasmorra(Number(m[1]), Number(m[2]))) : null;
}
