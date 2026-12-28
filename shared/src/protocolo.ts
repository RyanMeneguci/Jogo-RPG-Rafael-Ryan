import type { Atributos } from './formulas';
import type { IdClasse, Status, TipoDano } from './classes';
import type { IdCriatura } from './criaturas';
import { PRECO_MAXIMO, SLOTS, type Item, type Slot } from './itens';
import type { EstadoMissoes } from './missoes';

/** Personagem como aparece na API HTTP e na mensagem de boas-vindas. */
export interface Personagem {
  id: string;
  nome: string;
  classe: IdClasse;
  nivel: number;
  xp: number;
  ouro: number;
  /** null = vida cheia. */
  vida: number | null;
  atributos: Atributos;
  pontosAtributo: number;
  pontosHabilidade: number;
  zona: string;
  x: number;
  y: number;
  /** Grade fixa; null = espaço vazio. */
  inventario: (Item | null)[];
  equipados: Partial<Record<Slot, Item>>;
  passivas: Record<string, number>;
  missoes: EstadoMissoes;
  /** Já recebeu a arma inicial. */
  kit: boolean;
}

/** Parte do personagem que nasce vazia. */
export const progressoVazio = (): Pick<Personagem, 'inventario' | 'equipados' | 'passivas' | 'missoes' | 'kit'> => ({
  inventario: [], equipados: {}, passivas: {}, missoes: { ativas: {}, feitas: [] }, kit: false,
});

/** O que se sabe de um jogador, inimigo ou invocação ao entrar no campo de visão. */
export interface Entidade {
  id: string;
  nome: string;
  nivel: number;
  x: number;
  y: number;
  vida: number;
  vidaMax: number;
  status: Status[];
  papel: 'jogador' | 'monstro' | 'aliado';
  classe?: IdClasse;
  criatura?: IdCriatura;
  elite?: boolean;
}

/** Item no chão. Cada jogador só vê o próprio saque. */
export interface ItemChao {
  id: string;
  x: number;
  y: number;
  item: Item;
}

export interface MembroGrupo {
  id: string;
  nome: string;
  classe: IdClasse;
  nivel: number;
  vida: number;
  vidaMax: number;
  zona: string;
  lider: boolean;
}

export interface LadoTroca {
  nome: string;
  itens: Item[];
  ouro: number;
  pronto: boolean;
}

export interface Anuncio {
  id: string;
  vendedor: string;
  item: Item;
  preco: number;
  expira: number;
  meu: boolean;
}

export type CanalChat = 'global' | 'grupo' | 'sussurro' | 'sistema';

/** Atualização compacta: [id, x, y, está andando (0/1), vida, status]. */
export type Atualizacao = [string, number, number, 0 | 1, number, Status[]];

/** Acontecimentos de um instante, usados para animações e log. */
export type Evento =
  | { e: 'dano'; id: string; de: string | null; v: number; critico: boolean; tipo: TipoDano }
  | { e: 'texto'; id: string; v: 'esquiva' | 'bloqueio' | 'imune' }
  | { e: 'cura'; id: string; v: number }
  | { e: 'morte'; id: string; x: number; y: number }
  | { e: 'golpe'; id: string; alvo: string; tipo: TipoDano }
  | { e: 'projetil'; pid: number; x: number; y: number; dx: number; dy: number; vel: number; alcance: number; tipo: TipoDano }
  | { e: 'fim'; pid: number }
  | { e: 'area'; x: number; y: number; raio: number; tipo: TipoDano; dur: number; aviso: boolean }
  | { e: 'linha'; x: number; y: number; x2: number; y2: number; largura: number; tipo: TipoDano }
  | { e: 'cone'; x: number; y: number; dx: number; dy: number; alcance: number; graus: number; tipo: TipoDano }
  | { e: 'cadaver'; id: string }
  | { e: 'nivel'; id: string; v: number };

export type MensagemCliente =
  | { t: 'entrar'; token: string; personagemId: string }
  | { t: 'mover'; x: number; y: number }
  | { t: 'parar' }
  | { t: 'atacar'; id: string }
  | { t: 'habilidade'; i: number; x: number; y: number }
  | { t: 'pocao' }
  | { t: 'renascer' }
  | { t: 'retornar' }
  | { t: 'pegar'; id: string }
  | { t: 'equipar'; i: number }
  | { t: 'desequipar'; slot: Slot }
  | { t: 'moverItem'; de: number; para: number }
  | { t: 'descartar'; i: number }
  | { t: 'loja' }
  | { t: 'comprar'; id: string }
  | { t: 'vender'; i: number }
  | { t: 'reparar' }
  | { t: 'melhorar'; slot: Slot }
  | { t: 'curar' }
  | { t: 'reiniciar' }
  | { t: 'atributo'; a: keyof Atributos; n: number }
  | { t: 'passiva'; id: string }
  | { t: 'missao'; acao: 'aceitar' | 'entregar' | 'abandonar'; id: string }
  | { t: 'masmorra'; nivel: number }
  | { t: 'chat'; canal: 'global' | 'grupo' | 'sussurro'; para: string; msg: string }
  | { t: 'grupo'; acao: 'convidar' | 'aceitar' | 'recusar' | 'sair' | 'expulsar'; nome: string }
  | { t: 'troca'; acao: 'pedir' | 'aceitar' | 'recusar' | 'confirmar' | 'cancelar'; nome: string }
  /** Substitui a oferta inteira: posições do inventário e ouro. */
  | { t: 'oferta'; itens: number[]; ouro: number }
  | { t: 'leilao'; acao: 'listar' | 'comprar' | 'cancelar'; id: string }
  | { t: 'anunciar'; i: number; preco: number }
  | { t: 'ping'; c: number };

export type MensagemServidor =
  /** Ao entrar no mundo e a cada troca de zona. */
  | { t: 'bemvindo'; tempo: number; personagem: Personagem; entidades: Entidade[]; recurso: number; recargas: number[] }
  | {
      t: 'estado';
      tempo: number;
      novas?: Entidade[];
      saiu?: string[];
      e?: Atualizacao[];
      ev?: Evento[];
      recurso?: number;
    }
  /** Recarga iniciada, em segundos. Índice 6 = poção. */
  | { t: 'recarga'; i: number; s: number }
  | { t: 'aviso'; msg: string }
  | { t: 'morreu'; por: string; ouroPerdido: number }
  /** Personagem completo, sempre que itens, pontos, ouro ou missões mudam. */
  | { t: 'ficha'; personagem: Personagem }
  | { t: 'chao'; itens: ItemChao[] }
  | { t: 'loja'; itens: Item[] }
  | { t: 'chat'; canal: CanalChat; de: string; msg: string }
  /** Vazio = sem grupo. */
  | { t: 'grupo'; membros: MembroGrupo[] }
  | { t: 'convite'; tipo: 'grupo' | 'troca'; de: string }
  | { t: 'troca'; meu: LadoTroca; outro: LadoTroca }
  | { t: 'fimTroca' }
  | { t: 'leilao'; anuncios: Anuncio[] }
  | { t: 'pong'; c: number; tempo: number }
  | { t: 'erro'; codigo: 'sessao' | 'substituido' | 'invalido'; msg: string };

type Campo = (v: unknown) => boolean;
const texto = (max: number): Campo => (v) => typeof v === 'string' && v.length <= max;
const inteiro = (min: number, max: number): Campo => (v) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const numero: Campo = (v) => Number.isFinite(v);
const um = (...opcoes: readonly string[]): Campo => (v) => typeof v === 'string' && opcoes.includes(v);
const posicao = inteiro(0, 199);
const id = texto(80);
const nome = texto(16);

/** Formato exato de cada mensagem. Campo desconhecido é descartado; campo inválido recusa a mensagem. */
const FORMATO: Record<MensagemCliente['t'], Record<string, Campo>> = {
  entrar: { token: texto(200), personagemId: id },
  mover: { x: numero, y: numero },
  parar: {}, pocao: {}, renascer: {}, retornar: {}, loja: {}, reparar: {}, curar: {}, reiniciar: {},
  atacar: { id }, pegar: { id }, comprar: { id }, passiva: { id },
  habilidade: { i: inteiro(0, 5), x: numero, y: numero },
  equipar: { i: posicao }, descartar: { i: posicao }, vender: { i: posicao },
  desequipar: { slot: um(...SLOTS) }, melhorar: { slot: um(...SLOTS) },
  moverItem: { de: posicao, para: posicao },
  atributo: { a: um('forca', 'destreza', 'inteligencia', 'vitalidade'), n: inteiro(1, 500) },
  missao: { acao: um('aceitar', 'entregar', 'abandonar'), id },
  masmorra: { nivel: inteiro(1, 100) },
  chat: { canal: um('global', 'grupo', 'sussurro'), para: nome, msg: texto(200) },
  grupo: { acao: um('convidar', 'aceitar', 'recusar', 'sair', 'expulsar'), nome },
  troca: { acao: um('pedir', 'aceitar', 'recusar', 'confirmar', 'cancelar'), nome },
  oferta: { itens: (v) => Array.isArray(v) && v.length <= 12 && v.every(posicao), ouro: inteiro(0, PRECO_MAXIMO) },
  leilao: { acao: um('listar', 'comprar', 'cancelar'), id },
  anunciar: { i: posicao, preco: inteiro(1, PRECO_MAXIMO) },
  ping: { c: numero },
};

/** Converte texto recebido pela rede em mensagem válida, ou null. Nunca confie no cliente. */
export function lerMensagemCliente(dados: string): MensagemCliente | null {
  let m: any;
  try {
    m = JSON.parse(dados);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null || typeof m.t !== 'string' || !Object.hasOwn(FORMATO, m.t)) return null;
  const limpa: Record<string, unknown> = { t: m.t };
  for (const [campo, valido] of Object.entries(FORMATO[m.t as MensagemCliente['t']])) {
    if (!valido(m[campo])) return null;
    limpa[campo] = m[campo];
  }
  return limpa as MensagemCliente;
}
