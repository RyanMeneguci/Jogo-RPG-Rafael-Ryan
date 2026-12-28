import type { Atributos } from './formulas';
import type { IdClasse } from './classes';

/** Personagem como aparece na API HTTP e na mensagem de boas-vindas. */
export interface Personagem {
  id: string;
  nome: string;
  classe: IdClasse;
  nivel: number;
  xp: number;
  ouro: number;
  atributos: Atributos;
  pontosAtributo: number;
  pontosHabilidade: number;
  zona: string;
  x: number;
  y: number;
}

/** O que os outros jogadores sabem sobre alguém. */
export interface JogadorPublico {
  id: string;
  nome: string;
  classe: IdClasse;
  nivel: number;
  x: number;
  y: number;
}

/** Posição compacta: [id, x, y, está andando (0/1)]. */
export type EstadoJogador = [string, number, number, 0 | 1];

export type MensagemCliente =
  | { t: 'entrar'; token: string; personagemId: string }
  | { t: 'mover'; x: number; y: number }
  | { t: 'parar' }
  | { t: 'ping'; c: number };

export type MensagemServidor =
  | { t: 'bemvindo'; tempo: number; personagem: Personagem; jogadores: JogadorPublico[] }
  | { t: 'entrou'; jogador: JogadorPublico }
  | { t: 'saiu'; id: string }
  | { t: 'estado'; tempo: number; jogadores: EstadoJogador[] }
  | { t: 'pong'; c: number; tempo: number }
  | { t: 'erro'; codigo: 'sessao' | 'substituido' | 'invalido'; msg: string };

/** Converte texto recebido pela rede em mensagem válida, ou null. Nunca confie no cliente. */
export function lerMensagemCliente(texto: string): MensagemCliente | null {
  let m: any;
  try {
    m = JSON.parse(texto);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  switch (m.t) {
    case 'entrar':
      return typeof m.token === 'string' && typeof m.personagemId === 'string'
        ? { t: 'entrar', token: m.token, personagemId: m.personagemId }
        : null;
    case 'mover':
      return Number.isFinite(m.x) && Number.isFinite(m.y) ? { t: 'mover', x: m.x, y: m.y } : null;
    case 'parar':
      return { t: 'parar' };
    case 'ping':
      return Number.isFinite(m.c) ? { t: 'ping', c: m.c } : null;
    default:
      return null;
  }
}
