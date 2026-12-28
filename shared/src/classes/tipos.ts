import type { Atributos } from '../formulas';

export type IdClasse =
  | 'barbaro' | 'druida' | 'necromante' | 'renegado' | 'mago' | 'natispirito'
  | 'paladino' | 'bruxo' | 'cacador' | 'monge' | 'cruzado';

export type TipoDano = 'fisico' | 'fogo' | 'gelo' | 'raio' | 'veneno' | 'sagrado' | 'sombra' | 'nenhum';

export type Status =
  | 'veneno' | 'congelamento' | 'atordoamento' | 'sangramento' | 'queimadura'
  | 'lentidao' | 'fortalecido' | 'protegido' | 'regeneracao' | 'enfraquecido' | 'furtivo'
  | 'agonia' | 'imbuido' | 'invulneravel' | 'urso' | 'lobo';

export interface Recurso {
  nome: string;
  cor: string;
  maximo: number;
  inicial: number;
  /** Ganho (ou perda, se negativo) por segundo. */
  porSegundo: number;
  porAtaqueBasico: number;
  aoReceberDano: number;
  porAbate: number;
  descricao: string;
}

export interface Habilidade {
  nome: string;
  descricao: string;
  custo: number;
  /** Segundos. */
  recarga: number;
  /** Multiplicador sobre o dano base da arma (0 = não causa dano). */
  dano: number;
  tipo: TipoDano;
  efeitos: { status: Status; duracao: number }[];
}

export interface RamoPassivo {
  nome: string;
  foco: string;
}

export interface Classe {
  id: IdClasse;
  nome: string;
  resumo: string;
  cor: string;
  atributos: Atributos;
  atributoPrincipal: keyof Atributos;
  recurso: Recurso;
  habilidades: [Habilidade, Habilidade, Habilidade, Habilidade, Habilidade, Habilidade];
  passivas: [RamoPassivo, RamoPassivo, RamoPassivo];
  armas: string[];
  armadura: 'tecido' | 'couro' | 'malha' | 'placas';
}
