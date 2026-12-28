import { NIVEL_MAXIMO } from './constantes';

export interface Atributos {
  forca: number;
  destreza: number;
  inteligencia: number;
  vitalidade: number;
}

/** Vida máxima: base fixa, mais vitalidade e nível. */
export function vidaMaxima(atributos: Atributos, nivel: number): number {
  return 50 + atributos.vitalidade * 10 + (nivel - 1) * 8;
}

/** Velocidade em tiles por segundo. Destreza ajuda pouco e tem teto. */
export function velocidadeMovimento(atributos: Atributos): number {
  return 4.2 + Math.min(atributos.destreza * 0.01, 0.8);
}

/** Experiência necessária para sair do nível informado (0 no nível máximo). */
export function xpParaProximoNivel(nivel: number): number {
  if (nivel >= NIVEL_MAXIMO) return 0;
  return Math.round(100 * Math.pow(nivel, 1.8));
}
