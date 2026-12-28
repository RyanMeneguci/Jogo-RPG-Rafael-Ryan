import type { IdCriatura } from './criaturas';
import type { Raridade } from './itens';

export type AlvoMissao =
  | { t: 'especie'; especie: IdCriatura }
  | { t: 'zona'; zona: string }
  | { t: 'masmorra' }
  | { t: 'qualquer' };

export interface Missao {
  id: string;
  nome: string;
  texto: string;
  alvo: AlvoMissao;
  quantidade: number;
  nivel: number;
  /** Só aparece depois desta. */
  requer?: string;
  /** Pode ser refeita; a recompensa acompanha o nível do personagem. */
  repetivel?: boolean;
  item?: Raridade;
}

export const MISSOES: Missao[] = [
  { id: 'cinzas', nome: 'Primeiras Cinzas', texto: 'Os Cinzentos rondam a estrada. Abra caminho.', alvo: { t: 'especie', especie: 'cinzento' }, quantidade: 8, nivel: 1, item: 'magico' },
  { id: 'arcos', nome: 'Cordas Partidas', texto: 'Arqueiros de Osso derrubam nossos mensageiros.', alvo: { t: 'especie', especie: 'arqueiro' }, quantidade: 6, nivel: 2, requer: 'cinzas' },
  { id: 'rei', nome: 'O Rei sem Trono', texto: 'Algo com uma coroa partida reúne os mortos no sul dos Campos.', alvo: { t: 'especie', especie: 'rei_cinza' }, quantidade: 1, nivel: 5, requer: 'arcos', item: 'raro' },
  { id: 'brejo', nome: 'Água Parada', texto: 'O Brejo cresce a cada noite. Limpe a margem.', alvo: { t: 'zona', zona: 'brejo' }, quantidade: 30, nivel: 7, requer: 'rei' },
  { id: 'mae', nome: 'Mãe do Brejo', texto: 'Corte o mal pela raiz.', alvo: { t: 'especie', especie: 'mae_brejo' }, quantidade: 1, nivel: 13, requer: 'brejo', item: 'raro' },
  { id: 'geleira', nome: 'Onde o Fogo Morre', texto: 'Mantenha aberta a passagem da Geleira.', alvo: { t: 'zona', zona: 'geleira' }, quantidade: 40, nivel: 15, requer: 'mae' },
  { id: 'inverno', nome: 'Fim do Inverno', texto: 'O Senhor do Degelo espera no alto.', alvo: { t: 'especie', especie: 'senhor_gelo' }, quantidade: 1, nivel: 24, requer: 'geleira', item: 'lendario' },
  { id: 'contrato', nome: 'Contrato de Caça', texto: 'Trabalho nunca falta. Qualquer inimigo conta.', alvo: { t: 'qualquer' }, quantidade: 30, nivel: 1, repetivel: true },
  { id: 'fundo', nome: 'Descida', texto: 'Derrote o chefe de uma masmorra.', alvo: { t: 'masmorra' }, quantidade: 1, nivel: 3, repetivel: true, item: 'raro' },
];

export interface EstadoMissoes {
  /** Missão aceita → progresso. */
  ativas: Record<string, number>;
  feitas: string[];
}

export function missaoDisponivel(m: Missao, e: EstadoMissoes, nivel: number): boolean {
  if (m.id in e.ativas || (!m.repetivel && e.feitas.includes(m.id))) return false;
  return nivel >= m.nivel - 2 && (!m.requer || e.feitas.includes(m.requer));
}

export function recompensaMissao(m: Missao, nivel: number) {
  const n = m.repetivel ? nivel : m.nivel;
  const peso = m.repetivel ? 0.25 : 0.4;
  return { xp: Math.round(100 * Math.pow(n, 1.8) * peso), ouro: 30 + n * 20 };
}
