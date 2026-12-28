/** Itens: tipos, bônus, raridades e geração aleatória. O acaso entra por parâmetro, para poder testar. */
import { CLASSES } from './classes';
import type { Classe, IdClasse, TipoDano } from './classes';

export const ESPACOS_INVENTARIO = 40;

/** Tudo que pode melhorar um personagem, venha de item, conjunto ou passiva. */
export const BONUS = {
  forca: ['Força', ''], destreza: ['Destreza', ''], inteligencia: ['Inteligência', ''], vitalidade: ['Vitalidade', ''],
  vida: ['Vida', ''], vidaPct: ['Vida máxima', '%'], dano: ['Dano', '%'], critico: ['Chance de crítico', '%'],
  danoCritico: ['Dano crítico', '%'], esquiva: ['Esquiva', '%'], bloqueio: ['Bloqueio', '%'],
  armadura: ['Resistência física', '%'], resistencia: ['Todas as resistências', '%'],
  resFogo: ['Resistência a fogo', '%'], resGelo: ['Resistência a gelo', '%'], resRaio: ['Resistência a raio', '%'],
  resVeneno: ['Resistência a veneno', '%'], resSombra: ['Resistência a sombra', '%'],
  velocidade: ['Velocidade', '%'], velAtaque: ['Velocidade de ataque', '%'], recarga: ['Redução de recarga', '%'],
  roubo: ['Roubo de vida', '%'], recurso: ['Geração de recurso', '%'], ouro: ['Ouro encontrado', '%'], xp: ['Experiência', '%'],
  servos: ['Força dos servos', '%'], armadilha: ['Dano de armadilhas', '%'], continuo: ['Dano contínuo', '%'], cura: ['Cura recebida', '%'],
  danoFisico: ['Dano físico', '%'], danoFogo: ['Dano de fogo', '%'], danoGelo: ['Dano de gelo', '%'],
  danoRaio: ['Dano de raio', '%'], danoVeneno: ['Dano de veneno', '%'], danoSagrado: ['Dano sagrado', '%'], danoSombra: ['Dano sombrio', '%'],
} as const satisfies Record<string, readonly [string, '' | '%']>;
export type IdBonus = keyof typeof BONUS;

export const textoBonus = (b: IdBonus, v: number) =>
  `+${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${BONUS[b][1]} ${BONUS[b][0]}`;

export const SLOTS = [
  'arma', 'secundaria', 'capacete', 'peitoral', 'luvas', 'cinto', 'botas', 'amuleto', 'anel1', 'anel2',
] as const;
export type Slot = (typeof SLOTS)[number];
/** Os dois anéis usam o mesmo tipo de peça. */
export type TipoPeca = Exclude<Slot, 'anel1' | 'anel2'> | 'anel';
export const NOME_SLOT: Record<Slot, string> = {
  arma: 'Arma', secundaria: 'Mão secundária', capacete: 'Capacete', peitoral: 'Peitoral', luvas: 'Luvas', cinto: 'Cinto',
  botas: 'Botas', amuleto: 'Amuleto', anel1: 'Anel', anel2: 'Anel',
};

export type Raridade = 'comum' | 'magico' | 'raro' | 'lendario' | 'set';
export const RARIDADES: Record<Raridade, { nome: string; cor: string; peso: number; afixos: [number, number]; forca: number; valor: number }> = {
  comum: { nome: 'Comum', cor: '#d5d0c4', peso: 60, afixos: [0, 0], forca: 1, valor: 1 },
  magico: { nome: 'Mágico', cor: '#6f9bff', peso: 28, afixos: [1, 2], forca: 1.05, valor: 2.5 },
  raro: { nome: 'Raro', cor: '#f0d24a', peso: 10, afixos: [3, 4], forca: 1.12, valor: 6 },
  lendario: { nome: 'Lendário', cor: '#ff8a2a', peso: 1.2, afixos: [4, 4], forca: 1.25, valor: 16 },
  set: { nome: 'Conjunto', cor: '#4fd37a', peso: 0.8, afixos: [3, 3], forca: 1.2, valor: 16 },
};

export type Peso = Classe['armadura'];
const PESOS: Peso[] = ['tecido', 'couro', 'malha', 'placas'];
const FATOR_PESO: Record<Peso, number> = { tecido: 0.6, couro: 0.8, malha: 1, placas: 1.2 };

export type PoderLendario = 'brasa' | 'sede' | 'eco' | 'geada' | 'espinhos' | 'ceifa';
export const PODERES: Record<PoderLendario, string> = {
  brasa: 'Golpes têm 15% de chance de explodir em chamas',
  sede: 'Cada abate recupera 5% da vida',
  eco: 'Habilidades têm 12% de chance de não entrar em recarga',
  geada: 'Acertos críticos congelam o alvo por 1 s',
  espinhos: 'Quem fere você sofre 30% do dano de volta',
  ceifa: 'Causa 50% mais dano a inimigos com menos de 30% da vida',
};
const LENDARIOS: { nome: string; peca: TipoPeca; poder: PoderLendario }[] = [
  { nome: 'Última Fagulha', peca: 'arma', poder: 'brasa' },
  { nome: 'Fim de Conversa', peca: 'arma', poder: 'ceifa' },
  { nome: 'Coroa do Sedento', peca: 'capacete', poder: 'sede' },
  { nome: 'Casca de Ouriço', peca: 'peitoral', poder: 'espinhos' },
  { nome: 'Mãos de Janeiro', peca: 'luvas', poder: 'geada' },
  { nome: 'Nó do Tempo', peca: 'cinto', poder: 'eco' },
  { nome: 'Rastro de Brasa', peca: 'botas', poder: 'brasa' },
  { nome: 'Voz que Volta', peca: 'amuleto', poder: 'eco' },
  { nome: 'Lágrima do Degelo', peca: 'anel', poder: 'geada' },
  { nome: 'Dívida de Sangue', peca: 'anel', poder: 'sede' },
];

export type IdSet = 'vigilia' | 'cinza' | 'vendaval';
type Bonus = [IdBonus, number][];
export const CONJUNTOS: Record<IdSet, { nome: string; bonus: { pecas: number; dar: Bonus }[] }> = {
  vigilia: {
    nome: 'Vigília Eterna',
    bonus: [
      { pecas: 2, dar: [['vidaPct', 10]] }, { pecas: 3, dar: [['resistencia', 12], ['armadura', 8]] },
      { pecas: 5, dar: [['vidaPct', 15], ['cura', 30]] },
    ],
  },
  cinza: {
    nome: 'Cinza Viva',
    bonus: [
      { pecas: 2, dar: [['dano', 8]] }, { pecas: 3, dar: [['danoCritico', 25]] },
      { pecas: 5, dar: [['dano', 20], ['recarga', 10]] },
    ],
  },
  vendaval: {
    nome: 'Passo do Vendaval',
    bonus: [
      { pecas: 2, dar: [['velocidade', 8]] }, { pecas: 3, dar: [['critico', 6]] },
      { pecas: 5, dar: [['velAtaque', 20], ['esquiva', 8]] },
    ],
  },
};
const PECAS_SET: TipoPeca[] = ['capacete', 'peitoral', 'luvas', 'cinto', 'botas'];

export interface Item {
  id: string;
  nome: string;
  peca: TipoPeca;
  /** Tipo de arma ("espada") ou de armadura ("couro"). Vazio em joias. */
  tipo: string;
  raridade: Raridade;
  nivel: number;
  dano?: number;
  armadura?: number;
  afixos: { b: IdBonus; v: number }[];
  poder?: PoderLendario;
  set?: IdSet;
  /** Zerada, a peça não dá bônus até ser reparada. */
  dur: number;
  durMax: number;
  /** Melhorias feitas no ferreiro. */
  mais: number;
}

export const MELHORIA_MAXIMA = 5;
const SECUNDARIAS = new Set(['escudo', 'crânio', 'orbe', 'aljava', 'totem', 'grimório']);
const ehSecundaria = (tipo: string) => SECUNDARIAS.has(tipo);

/** A classe pode usar esta peça? Armaduras: o peso da classe ou mais leve. */
export function podeUsar(classe: IdClasse, nivel: number, item: Item): string | null {
  const c = CLASSES[classe];
  if (item.nivel > nivel) return `Requer nível ${item.nivel}`;
  if (item.peca === 'arma' || item.peca === 'secundaria') {
    return c.armas.includes(item.tipo) ? null : `${c.nome} não usa ${item.tipo}`;
  }
  if (!item.tipo) return null;
  return PESOS.indexOf(item.tipo as Peso) <= PESOS.indexOf(c.armadura) ? null : `${c.nome} não usa ${item.tipo}`;
}

/** Faixa de cada afixo: base + ganho por nível do item. A rolagem fica entre 60% e 100% disso. */
const FAIXAS: Partial<Record<IdBonus, [number, number]>> = {
  forca: [1.5, 0.35], destreza: [1.5, 0.35], inteligencia: [1.5, 0.35], vitalidade: [1.5, 0.35], vida: [8, 3],
  dano: [3, 0.08], critico: [1, 0.03], danoCritico: [5, 0.15], velAtaque: [2, 0.04], esquiva: [1, 0.02],
  resFogo: [5, 0.12], resGelo: [5, 0.12], resRaio: [5, 0.12], resVeneno: [5, 0.12], resSombra: [5, 0.12],
  resistencia: [2, 0.06], armadura: [1, 0.03], velocidade: [2, 0.03], recarga: [1.5, 0.03], roubo: [0.5, 0.01],
  recurso: [4, 0.1], ouro: [5, 0.2], xp: [2, 0.05],
};
const ATRIBUTOS: IdBonus[] = ['forca', 'destreza', 'inteligencia', 'vitalidade'];
const DEFESAS: IdBonus[] = ['vida', 'resFogo', 'resGelo', 'resRaio', 'resVeneno', 'resSombra', 'armadura'];
const OFENSAS: IdBonus[] = ['dano', 'critico', 'danoCritico', 'velAtaque'];
const JOIAS: IdBonus[] = [...ATRIBUTOS, ...OFENSAS, 'vida', 'resistencia', 'recarga', 'roubo', 'recurso', 'ouro', 'xp'];
const AFIXOS: Record<TipoPeca, IdBonus[]> = {
  arma: [...ATRIBUTOS, ...OFENSAS, 'roubo', 'recurso'],
  secundaria: [...ATRIBUTOS, 'dano', 'critico', 'vida', 'recarga', 'recurso', 'resistencia'],
  capacete: [...ATRIBUTOS, ...DEFESAS, 'recarga', 'xp'],
  peitoral: [...ATRIBUTOS, ...DEFESAS],
  luvas: [...ATRIBUTOS, ...DEFESAS, 'critico', 'velAtaque'],
  cinto: [...ATRIBUTOS, ...DEFESAS, 'ouro'],
  botas: [...ATRIBUTOS, ...DEFESAS, 'velocidade', 'esquiva'],
  amuleto: JOIAS, anel: JOIAS,
};

export function faixaAfixo(b: IdBonus, nivel: number): [number, number] {
  const [base, porNivel] = FAIXAS[b]!;
  const max = base + porNivel * nivel;
  return [max * 0.6, max];
}

const NOME_PECA: Record<TipoPeca, string> = {
  arma: '', secundaria: '', capacete: 'Capacete', peitoral: 'Peitoral', luvas: 'Luvas', cinto: 'Cinto', botas: 'Botas',
  amuleto: 'Amuleto', anel: 'Anel',
};
const SUFIXO: Partial<Record<IdBonus, string>> = {
  forca: 'do Touro', destreza: 'do Falcão', inteligencia: 'da Coruja', vitalidade: 'do Carvalho', vida: 'do Fôlego',
  dano: 'da Ruína', critico: 'do Olho Frio', danoCritico: 'do Carrasco', velAtaque: 'da Pressa', esquiva: 'da Névoa',
  roubo: 'da Sanguessuga', recurso: 'da Nascente', recarga: 'do Relógio', ouro: 'do Avarento', xp: 'do Aprendiz',
  velocidade: 'do Corredor', armadura: 'da Bigorna', resistencia: 'do Prisma',
};
const RARO = [
  ['Presságio', 'Eco', 'Juramento', 'Vulto', 'Ferrão', 'Lamento', 'Véu', 'Marca'],
  ['de Brasalva', 'da Vigília', 'do Exílio', 'da Fuligem', 'do Inverno', 'dos Mudos', 'da Última Hora', 'do Abismo'],
] as const;

export interface OpcoesItem {
  id: string;
  nivel: number;
  classe: IdClasse;
  /** Multiplica a chance das raridades altas. */
  sorte?: number;
  minimo?: Raridade;
  raridade?: Raridade;
  peca?: TipoPeca;
}

const ORDEM: Raridade[] = ['comum', 'magico', 'raro', 'set', 'lendario'];

export function sortearRaridade(sorte: number, minimo: Raridade, acaso: () => number): Raridade {
  const pesos = ORDEM.map((r, i) => (i < ORDEM.indexOf(minimo) ? 0 : RARIDADES[r].peso * (i >= 2 ? sorte : 1)));
  let x = acaso() * pesos.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ORDEM.length; i++) if ((x -= pesos[i]!) < 0) return ORDEM[i]!;
  return minimo;
}

export function gerarItem(o: OpcoesItem, acaso: () => number = Math.random): Item {
  const um = <T>(l: readonly T[]): T => l[Math.min(l.length - 1, Math.floor(acaso() * l.length))]!;
  const arredondar = (v: number, casas: 0 | 1) => (casas ? Math.max(0.1, Math.round(v * 10) / 10) : Math.max(1, Math.round(v)));
  const raridade = o.raridade ?? sortearRaridade(o.sorte ?? 1, o.minimo ?? 'comum', acaso);
  // 75% das quedas servem para a classe de quem matou.
  const classe = acaso() < 0.75 ? CLASSES[o.classe] : um(Object.values(CLASSES));

  let modelo: (typeof LENDARIOS)[number] | undefined;
  let peca = o.peca;
  if (raridade === 'lendario') {
    const opcoes = LENDARIOS.filter((l) => !peca || l.peca === peca);
    modelo = um(opcoes.length ? opcoes : LENDARIOS);
    peca = modelo.peca;
  } else if (raridade === 'set') {
    if (!peca || !PECAS_SET.includes(peca)) peca = um(PECAS_SET);
  }
  peca ??= acaso() < 0.3 ? 'arma' : um(Object.keys(AFIXOS) as TipoPeca[]);

  let tipo = '';
  if (peca === 'secundaria') {
    const opcoes = classe.armas.filter(ehSecundaria);
    if (opcoes.length) tipo = um(opcoes);
    else peca = 'arma';
  }
  if (peca === 'arma') tipo = um(classe.armas.filter((a) => !ehSecundaria(a)));
  else if (NOME_PECA[peca] && peca !== 'amuleto' && peca !== 'anel') tipo = classe.armadura;

  const { forca, afixos: [min, max] } = RARIDADES[raridade];
  const candidatos = [...AFIXOS[peca]];
  const afixos: Item['afixos'] = [];
  for (let n = min + Math.floor(acaso() * (max - min + 1)); n > 0 && candidatos.length; n--) {
    // O primeiro afixo de armas e joias tende ao atributo principal da classe.
    const principal = classe.atributoPrincipal as IdBonus;
    const b = !afixos.length && acaso() < 0.5 && candidatos.includes(principal) ? principal : um(candidatos);
    candidatos.splice(candidatos.indexOf(b), 1);
    const [a, z] = faixaAfixo(b, o.nivel);
    afixos.push({ b, v: arredondar(a + (z - a) * acaso(), BONUS[b][1] ? 1 : 0) });
  }

  const base = tipo && (peca === 'arma' || peca === 'secundaria')
    ? tipo[0]!.toUpperCase() + tipo.slice(1)
    : NOME_PECA[peca] + (tipo ? ` de ${tipo}` : '');
  const set = raridade === 'set' ? um(Object.keys(CONJUNTOS) as IdSet[]) : undefined;
  const nome = modelo?.nome
    ?? (set ? `${NOME_PECA[peca]} · ${CONJUNTOS[set].nome}`
      : raridade === 'raro' ? `${um(RARO[0])} ${um(RARO[1])}`
        : raridade === 'magico' ? `${base} ${SUFIXO[afixos[0]!.b] ?? 'da Muralha'}` : base);

  const item: Item = { id: o.id, nome, peca, tipo, raridade, nivel: o.nivel, afixos, dur: 40, durMax: 40, mais: 0 };
  const variacao = 0.95 + acaso() * 0.1;
  if (peca === 'arma') item.dano = arredondar((8 + o.nivel * 2) * forca * variacao, 1);
  if (peca === 'secundaria') item.armadura = arredondar((3 + o.nivel) * forca * (tipo === 'escudo' ? 1.5 : 0.5), 0);
  if (PECAS_SET.includes(peca)) {
    item.armadura = arredondar((3 + o.nivel * 1.2) * forca * variacao * FATOR_PESO[tipo as Peso] * (peca === 'peitoral' ? 1.5 : 1), 0);
  }
  if (modelo) item.poder = modelo.poder;
  if (set) item.set = set;
  return item;
}

/** Arma simples de quem acabou de chegar. */
export function armaInicial(classe: IdClasse, id: string): Item {
  const tipo = CLASSES[classe].armas.find((a) => !ehSecundaria(a))!;
  return {
    id, nome: `${tipo[0]!.toUpperCase()}${tipo.slice(1)} gasta`, peca: 'arma', tipo, raridade: 'comum', nivel: 1,
    dano: 10, afixos: [], dur: 40, durMax: 40, mais: 0,
  };
}

/** Bônus de cada melhoria sobre dano ou armadura. */
export const fatorMelhoria = (i: Item) => 1 + i.mais * 0.06;

// ---------- Economia ----------

export const valorVenda = (i: Item) => Math.round((3 + i.nivel * 2) * RARIDADES[i.raridade].valor);
export const precoCompra = (i: Item) => valorVenda(i) * 5;
export const custoReparo = (i: Item) => Math.ceil(valorVenda(i) * 0.6 * (1 - i.dur / i.durMax));
export const custoMelhoria = (i: Item) => Math.round(valorVenda(i) * 2 * Math.pow(1.8, i.mais)) + 20;
export const custoReinicio = (nivel: number) => 40 * nivel;
/** Leilão: taxa para anunciar (perdida) e comissão sobre a venda. */
export const taxaAnuncio = (preco: number) => Math.max(5, Math.ceil(preco * 0.03));
export const liquidoLeilao = (preco: number) => Math.floor(preco * 0.9);
export const PRECO_MAXIMO = 100_000_000;
export const ANUNCIOS_POR_PERSONAGEM = 10;
export const DURACAO_ANUNCIO_MS = 48 * 3600 * 1000;

export const DANO_BONUS: Partial<Record<TipoDano, IdBonus>> = {
  fisico: 'danoFisico', fogo: 'danoFogo', gelo: 'danoGelo', raio: 'danoRaio', veneno: 'danoVeneno',
  sagrado: 'danoSagrado', sombra: 'danoSombra',
};
