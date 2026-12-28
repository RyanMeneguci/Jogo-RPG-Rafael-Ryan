/** Inimigos e invocações. */
import type { Status, TipoDano } from './classes/tipos';
import type { Resistencias } from './combate';

export type IdCriatura =
  | 'cinzento' | 'arqueiro' | 'brutamontes' | 'cuspidor'
  | 'afogado' | 'aranha' | 'lobo_gelo' | 'xama'
  | 'rei_cinza' | 'mae_brejo' | 'senhor_gelo'
  | 'lobo' | 'esqueleto' | 'golem' | 'diabrete';

export interface TipoCriatura {
  nome: string;
  cor: string;
  /** Escala do desenho. */
  tamanho: number;
  vida: number;
  /** Poder por golpe. Em invocações é substituído pelo poder do dono. */
  dano: number;
  tipo: TipoDano;
  alcance: number;
  intervalo: number;
  velocidade: number;
  resistencias: Resistencias;
  efeito?: { status: Status; duracao: number; chance: number };
  /** Chefes têm golpes especiais e saque garantido. */
  chefe?: { capanga: IdCriatura };
}

export const CRIATURAS: Record<IdCriatura, TipoCriatura> = {
  cinzento: {
    nome: 'Cinzento', cor: '#8a8178', tamanho: 0.9, vida: 45, dano: 7, tipo: 'fisico',
    alcance: 1.3, intervalo: 1.2, velocidade: 3.2, resistencias: { fogo: 0.3, gelo: -0.2 },
  },
  arqueiro: {
    nome: 'Arqueiro de Osso', cor: '#cfc6a8', tamanho: 0.95, vida: 34, dano: 8, tipo: 'fisico',
    alcance: 7, intervalo: 1.9, velocidade: 2.6, resistencias: { veneno: 0.5, sagrado: -0.3 },
  },
  brutamontes: {
    nome: 'Brutamontes', cor: '#7a4a3c', tamanho: 1.5, vida: 140, dano: 17, tipo: 'fisico',
    alcance: 1.7, intervalo: 2.1, velocidade: 2.1, resistencias: { fisico: 0.2, raio: -0.2 },
    efeito: { status: 'atordoamento', duracao: 0.7, chance: 0.2 },
  },
  cuspidor: {
    nome: 'Cuspidor', cor: '#6f8f3a', tamanho: 0.85, vida: 42, dano: 5, tipo: 'veneno',
    alcance: 6, intervalo: 2.2, velocidade: 2.4, resistencias: { veneno: 0.75, fogo: -0.3 },
    efeito: { status: 'veneno', duracao: 4, chance: 1 },
  },
  afogado: {
    nome: 'Afogado', cor: '#5f7f78', tamanho: 1, vida: 60, dano: 8, tipo: 'fisico',
    alcance: 1.3, intervalo: 1.4, velocidade: 2.7, resistencias: { gelo: 0.3, raio: -0.3 },
    efeito: { status: 'lentidao', duracao: 2, chance: 0.3 },
  },
  aranha: {
    nome: 'Tecelã', cor: '#5b4a6b', tamanho: 0.8, vida: 36, dano: 6, tipo: 'veneno',
    alcance: 1.3, intervalo: 0.9, velocidade: 4, resistencias: { veneno: 0.6, fogo: -0.3 },
    efeito: { status: 'veneno', duracao: 3, chance: 0.4 },
  },
  lobo_gelo: {
    nome: 'Lobo Pálido', cor: '#b9d3e2', tamanho: 1, vida: 46, dano: 8, tipo: 'fisico',
    alcance: 1.3, intervalo: 0.9, velocidade: 4.4, resistencias: { gelo: 0.6, fogo: -0.3 },
  },
  xama: {
    nome: 'Xamã do Degelo', cor: '#6f8fc0', tamanho: 1, vida: 44, dano: 9, tipo: 'gelo',
    alcance: 7, intervalo: 2, velocidade: 2.6, resistencias: { gelo: 0.75, fogo: -0.3 },
    efeito: { status: 'lentidao', duracao: 2, chance: 0.6 },
  },
  rei_cinza: {
    nome: 'Rei Cinzento', cor: '#a39482', tamanho: 2, vida: 620, dano: 16, tipo: 'fisico',
    alcance: 2, intervalo: 1.6, velocidade: 2.7, resistencias: { fogo: 0.3, gelo: -0.1 }, chefe: { capanga: 'cinzento' },
  },
  mae_brejo: {
    nome: 'Mãe do Brejo', cor: '#4f7a45', tamanho: 2.1, vida: 680, dano: 14, tipo: 'veneno',
    alcance: 5, intervalo: 1.8, velocidade: 2.4, resistencias: { veneno: 0.75, fogo: -0.2 }, chefe: { capanga: 'aranha' },
    efeito: { status: 'veneno', duracao: 4, chance: 0.5 },
  },
  senhor_gelo: {
    nome: 'Senhor do Degelo', cor: '#8fc4e8', tamanho: 2.2, vida: 760, dano: 17, tipo: 'gelo',
    alcance: 2, intervalo: 1.7, velocidade: 2.8, resistencias: { gelo: 0.75, fogo: -0.2 }, chefe: { capanga: 'lobo_gelo' },
    efeito: { status: 'lentidao', duracao: 2, chance: 0.4 },
  },
  lobo: {
    nome: 'Lobo', cor: '#9a8f7c', tamanho: 0.8, vida: 60, dano: 0, tipo: 'fisico',
    alcance: 1.3, intervalo: 0.9, velocidade: 5.2, resistencias: {},
  },
  esqueleto: {
    nome: 'Esqueleto', cor: '#dcd6c2', tamanho: 0.9, vida: 45, dano: 0, tipo: 'fisico',
    alcance: 1.3, intervalo: 1, velocidade: 4.4, resistencias: { veneno: 0.75 },
  },
  golem: {
    nome: 'Golem de Ossos', cor: '#b8b09a', tamanho: 1.5, vida: 220, dano: 0, tipo: 'fisico',
    alcance: 1.7, intervalo: 1.8, velocidade: 3.8, resistencias: { fisico: 0.4, veneno: 0.75 },
  },
  diabrete: {
    nome: 'Diabrete', cor: '#c0442e', tamanho: 0.7, vida: 50, dano: 0, tipo: 'fogo',
    alcance: 7, intervalo: 1.1, velocidade: 4.4, resistencias: { fogo: 0.75 },
  },
};

/** A vida acompanha o crescimento esperado do poder do jogador (arma × atributos), para o combate não perder a graça. */
export const vidaCriatura = (t: TipoCriatura, nivel: number) =>
  Math.round((t.vida * (8 + 2 * nivel) * (1.3 + 0.1 * nivel)) / 14);
export const danoCriatura = (t: TipoCriatura, nivel: number) =>
  t.dano * (1 + (nivel - 1) * 0.2 + (nivel - 1) ** 2 * 0.006);

/** Experiência por abate, proporcional à dificuldade da espécie. */
export function xpCriatura(t: TipoCriatura, nivel: number, nivelJogador: number, elite: boolean): number {
  const base = 9 * Math.pow(nivel, 1.35) * (t.chefe ? 12 : Math.max(0.7, t.vida / 60)) * (elite ? 3 : 1);
  // Inimigos bem abaixo do nível rendem cada vez menos.
  return Math.max(1, Math.round(base * Math.max(0.05, Math.min(1, 1 - (nivelJogador - nivel - 3) * 0.12))));
}
