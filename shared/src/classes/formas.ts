/** Como cada habilidade funciona no mundo: alcance, área, projétil, invocação. */
import type { IdCriatura } from '../criaturas';
import type { IdClasse, TipoDano } from './tipos';

export type Forma =
  /** Um inimigo, perto ou longe. */
  | { t: 'alvo'; alcance: number }
  /** Surge às costas do inimigo e ataca. */
  | { t: 'atras'; alcance: number }
  /** Salta de inimigo em inimigo. */
  | { t: 'corrente'; alcance: number; saltos: number }
  | { t: 'projetil'; alcance: number; velocidade: number; perfura?: boolean; explosao?: number }
  | { t: 'cone'; alcance: number; graus: number }
  | { t: 'linha'; alcance: number; largura: number }
  /** Alcance 0 = em volta de quem conjura. */
  | { t: 'area'; alcance: number; raio: number; atraso?: number; puxa?: boolean }
  /** Área persistente: causa o dano a cada segundo. */
  | { t: 'zona'; alcance: number; raio: number; duracao: number }
  | { t: 'armadilha'; raio: number; duracao: number }
  /** Desloca o personagem; raio 0 = sem impacto. */
  | { t: 'salto'; alcance: number; raio: number }
  | { t: 'pessoal' }
  | { t: 'grupo'; raio: number }
  | { t: 'invocar'; criatura: IdCriatura; quantidade: number; duracao: number }
  | { t: 'cadaver'; alcance: number; raio: number };

const corpo: Forma = { t: 'alvo', alcance: 1.7 };
const pessoal: Forma = { t: 'pessoal' };
const grupo: Forma = { t: 'grupo', raio: 8 };

type Seis = [Forma, Forma, Forma, Forma, Forma, Forma];

export const FORMAS: Record<IdClasse, Seis> = {
  barbaro: [corpo, { t: 'area', alcance: 0, raio: 2.2 }, { t: 'salto', alcance: 6, raio: 2 }, grupo, corpo, pessoal],
  druida: [
    { t: 'linha', alcance: 7, largura: 1 }, pessoal, pessoal,
    { t: 'invocar', criatura: 'lobo', quantidade: 2, duracao: 20 },
    { t: 'area', alcance: 7, raio: 2.4, puxa: true }, grupo,
  ],
  necromante: [
    { t: 'projetil', alcance: 9, velocidade: 12, perfura: true },
    { t: 'invocar', criatura: 'esqueleto', quantidade: 3, duracao: 30 },
    { t: 'zona', alcance: 7, raio: 2.2, duracao: 6 },
    { t: 'cadaver', alcance: 9, raio: 2.5 },
    { t: 'alvo', alcance: 7 },
    { t: 'invocar', criatura: 'golem', quantidade: 1, duracao: 40 },
  ],
  renegado: [
    corpo, { t: 'atras', alcance: 7 }, pessoal,
    { t: 'armadilha', raio: 1.6, duracao: 20 }, { t: 'cone', alcance: 5, graus: 60 }, pessoal,
  ],
  mago: [
    { t: 'projetil', alcance: 9, velocidade: 12, explosao: 1.8 },
    { t: 'area', alcance: 0, raio: 3 },
    { t: 'corrente', alcance: 8, saltos: 4 },
    { t: 'salto', alcance: 7, raio: 0 },
    pessoal,
    { t: 'area', alcance: 9, raio: 2.8, atraso: 1.2 },
  ],
  natispirito: [
    corpo, { t: 'salto', alcance: 5, raio: 1.8 }, { t: 'linha', alcance: 7, largura: 1.2 },
    pessoal, { t: 'area', alcance: 0, raio: 3 }, { t: 'area', alcance: 0, raio: 3.5 },
  ],
  paladino: [
    corpo, grupo, grupo, { t: 'projetil', alcance: 8, velocidade: 11 },
    { t: 'zona', alcance: 0, raio: 2.8, duracao: 6 }, pessoal,
  ],
  bruxo: [
    { t: 'projetil', alcance: 9, velocidade: 11 },
    { t: 'area', alcance: 8, raio: 3 },
    { t: 'alvo', alcance: 7 },
    { t: 'invocar', criatura: 'diabrete', quantidade: 1, duracao: 25 },
    { t: 'alvo', alcance: 8 },
    { t: 'area', alcance: 8, raio: 3, atraso: 0.8 },
  ],
  cacador: [
    { t: 'projetil', alcance: 10, velocidade: 15, perfura: true },
    { t: 'area', alcance: 9, raio: 2.5, atraso: 0.5 },
    { t: 'salto', alcance: 4, raio: 0 },
    { t: 'armadilha', raio: 2, duracao: 20 },
    { t: 'projetil', alcance: 10, velocidade: 14 },
    { t: 'alvo', alcance: 10 },
  ],
  monge: [
    corpo, { t: 'area', alcance: 0, raio: 2.2 }, corpo, { t: 'salto', alcance: 6, raio: 1.2 }, pessoal, corpo,
  ],
  cruzado: [
    { t: 'cone', alcance: 2.6, graus: 120 }, { t: 'salto', alcance: 6, raio: 1.6 },
    { t: 'linha', alcance: 7, largura: 1.4 }, pessoal, { t: 'area', alcance: 5, raio: 2.8 }, pessoal,
  ],
};

export interface AtaqueBasico {
  alcance: number;
  /** Segundos entre golpes. */
  intervalo: number;
  dano: number;
  tipo: TipoDano;
}

const golpe = (intervalo = 0.8, dano = 1): AtaqueBasico => ({ alcance: 1.6, intervalo, dano, tipo: 'fisico' });
const tiro = (tipo: TipoDano, alcance = 7): AtaqueBasico => ({ alcance, intervalo: 0.9, dano: 0.9, tipo });

export const ATAQUES_BASICOS: Record<IdClasse, AtaqueBasico> = {
  barbaro: golpe(), druida: tiro('fisico', 6), necromante: tiro('sombra'), renegado: golpe(0.6, 0.8),
  mago: tiro('raio'), natispirito: golpe(0.7, 0.9), paladino: golpe(), bruxo: tiro('sombra'),
  cacador: tiro('fisico', 9), monge: golpe(0.55, 0.75), cruzado: golpe(1.1, 1.4),
};
