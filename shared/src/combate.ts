/** Regras numéricas de combate. Funções puras: o acaso entra por parâmetro, para poder testar. */
import type { Atributos } from './formulas';
import type { Classe, Status, TipoDano } from './classes';

/** Efeitos que vão para quem conjura (ou aliados). Os demais vão para os inimigos atingidos. */
const BENEFICOS: ReadonlySet<Status> = new Set([
  'fortalecido', 'protegido', 'regeneracao', 'furtivo', 'imbuido', 'invulneravel', 'urso', 'lobo',
]);
export const ehBenefico = (s: Status) => BENEFICOS.has(s);

/** Dano por segundo dos efeitos contínuos, como fração do poder de quem aplicou. */
export const DANO_CONTINUO: Partial<Record<Status, { fracao: number; tipo: TipoDano }>> = {
  veneno: { fracao: 0.25, tipo: 'veneno' },
  sangramento: { fracao: 0.25, tipo: 'fisico' },
  queimadura: { fracao: 0.3, tipo: 'fogo' },
  agonia: { fracao: 0.1, tipo: 'sombra' },
};

/** Agonia cresce a cada segundo; os outros são constantes. */
export function danoContinuo(status: Status, poder: number, segundosAtivo: number): number {
  const d = DANO_CONTINUO[status];
  if (!d) return 0;
  const crescimento = status === 'agonia' ? 1 + Math.min(segundosAtivo, 10) * 0.5 : 1;
  return poder * d.fracao * crescimento;
}

/** Regeneração: fração da vida máxima por segundo. */
export const CURA_REGENERACAO = 0.04;
export const CURA_POCAO = 0.4;
export const RECARGA_POCAO = 15;
export const PERDA_OURO_MORTE = 0.1;
/** Intervalo mínimo entre duas habilidades. */
export const RECARGA_GLOBAL = 0.4;

type TemStatus = (s: Status) => boolean;

export const incapacitado = (tem: TemStatus) => tem('congelamento') || tem('atordoamento');

export function fatorVelocidade(tem: TemStatus): number {
  return (tem('lentidao') ? 0.5 : 1) * (tem('lobo') ? 1.2 : 1);
}
/** Multiplica o dano causado. */
export function fatorAtaque(tem: TemStatus): number {
  return (tem('fortalecido') ? 1.3 : 1) * (tem('enfraquecido') ? 0.7 : 1);
}
/** Multiplica o dano recebido. */
export function fatorDefesa(tem: TemStatus): number {
  return (tem('protegido') ? 0.6 : 1) * (tem('urso') ? 0.7 : 1) * (tem('enfraquecido') ? 1.15 : 1);
}

/** Dano da arma multiplicado pelo atributo principal da classe. */
export function poderBase(classe: Classe, atributos: Atributos, danoArma: number): number {
  return danoArma * (1 + atributos[classe.atributoPrincipal] * 0.02);
}

export const chanceCritico = (a: Atributos) => Math.min(0.05 + a.destreza * 0.003, 0.5);
export const chanceEsquiva = (a: Atributos) => Math.min(0.02 + a.destreza * 0.003, 0.35);

export type Resistencias = Partial<Record<TipoDano, number>>;

export function resistenciasDaClasse(c: Classe): Resistencias {
  return { fisico: { tecido: 0.05, couro: 0.1, malha: 0.15, placas: 0.2 }[c.armadura] };
}

export interface EntradaDano {
  /** Poder do atacante, já com buffs. */
  poder: number;
  multiplicador: number;
  tipo: TipoDano;
  critico: number;
  /** Multiplicador do crítico (padrão 1,5). */
  danoCritico?: number;
  esquiva: number;
  bloqueio: number;
  resistencias: Resistencias;
  defesa: number;
}

export interface ResultadoDano {
  valor: number;
  critico: boolean;
  esquivou: boolean;
  bloqueou: boolean;
}

export function calcularDano(e: EntradaDano, acaso: () => number = Math.random): ResultadoDano {
  if (acaso() < e.esquiva) return { valor: 0, critico: false, esquivou: true, bloqueou: false };
  const critico = acaso() < e.critico;
  const bloqueou = acaso() < e.bloqueio;
  // Resistência limitada a 75%; negativa significa fraqueza.
  const resistencia = Math.max(-1, Math.min(e.resistencias[e.tipo] ?? 0, 0.75));
  const variacao = 0.9 + acaso() * 0.2;
  const bruto =
    e.poder * e.multiplicador * variacao * (critico ? e.danoCritico ?? 1.5 : 1) * (bloqueou ? 0.5 : 1) * (1 - resistencia) * e.defesa;
  return { valor: Math.max(1, Math.round(bruto)), critico, esquivou: false, bloqueou };
}
