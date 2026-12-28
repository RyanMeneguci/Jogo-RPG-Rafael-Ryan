import type { Classe, Habilidade, IdClasse, Recurso, Status, TipoDano } from './tipos';

export * from './tipos';
export * from './formas';
export * from './passivas';

// Atalhos para manter a tabela de classes legível.
const h = (
  nome: string, descricao: string, custo: number, recarga: number, dano: number,
  tipo: TipoDano, ...efeitos: [Status, number][]
): Habilidade => ({
  nome, descricao, custo, recarga, dano, tipo,
  efeitos: efeitos.map(([status, duracao]) => ({ status, duracao })),
});

const attr = (forca: number, destreza: number, inteligencia: number, vitalidade: number) =>
  ({ forca, destreza, inteligencia, vitalidade });

const rec = (
  nome: string, cor: string, inicial: number, porSegundo: number, porAtaqueBasico: number,
  aoReceberDano: number, porAbate: number, descricao: string,
): Recurso => ({ nome, cor, maximo: 100, inicial, porSegundo, porAtaqueBasico, aoReceberDano, porAbate, descricao });

const ramos = (...r: [string, string][]) =>
  r.map(([nome, foco]) => ({ nome, foco })) as Classe['passivas'];

export const CLASSES: Record<IdClasse, Classe> = {
  barbaro: {
    id: 'barbaro', nome: 'Bárbaro', cor: '#c0503a',
    resumo: 'Corpo a corpo brutal, com muita vida.',
    atributos: attr(14, 9, 5, 13), atributoPrincipal: 'forca',
    recurso: rec('Fúria', '#e0662f', 0, -2, 8, 4, 5, 'Sobe ao bater e apanhar; esfria com o tempo.'),
    habilidades: [
      h('Golpe Brutal', 'Pancada pesada em um alvo.', 20, 0, 2.0, 'fisico'),
      h('Redemoinho', 'Gira e atinge todos ao redor.', 30, 3, 1.4, 'fisico'),
      h('Salto Esmagador', 'Salta até o ponto e atordoa.', 25, 8, 1.8, 'fisico', ['atordoamento', 1.5]),
      h('Grito de Guerra', 'Aumenta o dano do grupo.', 0, 20, 0, 'nenhum', ['fortalecido', 10]),
      h('Rasgar', 'Corte que deixa o alvo sangrando.', 15, 4, 0.8, 'fisico', ['sangramento', 6]),
      h('Cólera Ancestral', 'Fúria total: mais dano por um tempo.', 50, 45, 0, 'nenhum', ['fortalecido', 15]),
    ],
    passivas: ramos(['Carnificina', 'Sangramento e crítico'], ['Muralha', 'Vida e resistência'], ['Senhor da Guerra', 'Gritos e fúria']),
    armas: ['machado', 'espada', 'maça', 'machado de duas mãos'], armadura: 'malha',
  },
  druida: {
    id: 'druida', nome: 'Druida', cor: '#5d9b4a',
    resumo: 'Magia da natureza, formas animais e companheiros.',
    atributos: attr(9, 8, 13, 11), atributoPrincipal: 'inteligencia',
    recurso: rec('Espírito', '#69c46a', 60, 4, 4, 0, 6, 'Flui com o tempo e volta em abates.'),
    habilidades: [
      h('Espinhos', 'Raízes perfuram e prendem.', 20, 2, 1.3, 'fisico', ['lentidao', 3]),
      h('Forma de Urso', 'Vira urso: mais defesa.', 30, 15, 0, 'nenhum', ['urso', 12]),
      h('Forma de Lobo', 'Vira lobo: ataques rápidos.', 30, 15, 0, 'nenhum', ['lobo', 12]),
      h('Chamar Matilha', 'Invoca dois lobos.', 40, 25, 0.6, 'fisico'),
      h('Ciclone', 'Vendaval que arrasta inimigos.', 35, 8, 1.6, 'raio', ['lentidao', 2]),
      h('Seiva Viva', 'Cura a si e aos aliados.', 30, 12, 0, 'nenhum', ['regeneracao', 8]),
    ],
    passivas: ramos(['Fera', 'Transformações'], ['Matilha', 'Invocações'], ['Tormenta', 'Magias naturais']),
    armas: ['cajado', 'maça', 'totem'], armadura: 'couro',
  },
  necromante: {
    id: 'necromante', nome: 'Necromante', cor: '#8fb8a8',
    resumo: 'Comanda mortos-vivos, sangue e veneno.',
    atributos: attr(7, 8, 15, 10), atributoPrincipal: 'inteligencia',
    recurso: rec('Essência', '#7fd6c2', 40, 1, 5, 0, 15, 'Vem principalmente das mortes próximas.'),
    habilidades: [
      h('Lança de Osso', 'Projétil que atravessa inimigos.', 20, 0, 1.7, 'fisico'),
      h('Erguer Esqueletos', 'Invoca servos esqueléticos.', 30, 10, 0.5, 'fisico'),
      h('Nuvem Pestilenta', 'Área venenosa persistente.', 25, 6, 0.5, 'veneno', ['veneno', 8]),
      h('Explosão de Cadáver', 'Detona um corpo próximo.', 15, 2, 2.2, 'sombra'),
      h('Sifão de Sangue', 'Drena vida do alvo.', 10, 4, 1.1, 'sombra', ['regeneracao', 4]),
      h('Golem de Ossos', 'Invoca um guardião resistente.', 60, 45, 1.2, 'fisico', ['atordoamento', 1]),
    ],
    passivas: ramos(['Legião', 'Servos'], ['Hemomancia', 'Magia de sangue'], ['Praga', 'Veneno e maldição']),
    armas: ['foice', 'adaga', 'varinha', 'crânio'], armadura: 'tecido',
  },
  renegado: {
    id: 'renegado', nome: 'Renegado', cor: '#8d6bb8',
    resumo: 'Rápido, furtivo e cheio de armadilhas.',
    atributos: attr(8, 15, 8, 10), atributoPrincipal: 'destreza',
    recurso: rec('Energia', '#e8d24a', 100, 12, 0, 0, 5, 'Regenera depressa.'),
    habilidades: [
      h('Punhalada', 'Ataque rápido; mais forte furtivo.', 20, 0, 1.6, 'fisico'),
      h('Passo das Sombras', 'Teleporta às costas do alvo.', 25, 8, 1.0, 'sombra'),
      h('Sumir', 'Fica furtivo.', 30, 18, 0, 'nenhum', ['furtivo', 6]),
      h('Armadilha de Estacas', 'Fere e prende quem pisar.', 30, 6, 1.5, 'fisico', ['lentidao', 4]),
      h('Leque de Lâminas', 'Lâminas em cone.', 35, 4, 1.2, 'fisico', ['sangramento', 4]),
      h('Lâmina Envenenada', 'Envenena os próximos golpes.', 20, 12, 0, 'nenhum', ['imbuido', 8]),
    ],
    passivas: ramos(['Assassino', 'Crítico e furtividade'], ['Sabotador', 'Armadilhas'], ['Acrobata', 'Esquiva e velocidade']),
    armas: ['adaga', 'espada curta', 'besta leve'], armadura: 'couro',
  },
  mago: {
    id: 'mago', nome: 'Mago', cor: '#4f8fe0',
    resumo: 'Fogo, gelo e raio em área.',
    atributos: attr(6, 8, 17, 9), atributoPrincipal: 'inteligencia',
    recurso: rec('Arcano', '#5aa9ff', 100, 8, 2, 0, 3, 'Regenera constantemente.'),
    habilidades: [
      h('Bola de Fogo', 'Explode no impacto.', 25, 0, 1.8, 'fogo', ['queimadura', 3]),
      h('Nova Glacial', 'Congela ao redor.', 30, 10, 1.0, 'gelo', ['congelamento', 2]),
      h('Corrente de Raios', 'Salta entre inimigos.', 30, 3, 1.4, 'raio'),
      h('Teleporte', 'Move instantaneamente.', 20, 8, 0, 'nenhum'),
      h('Escudo Arcano', 'Barreira protetora.', 35, 18, 0, 'nenhum', ['protegido', 6]),
      h('Meteoro', 'Impacto devastador atrasado.', 60, 20, 4.0, 'fogo', ['queimadura', 5]),
    ],
    passivas: ramos(['Piromancia', 'Fogo'], ['Criomancia', 'Gelo e controle'], ['Eletromancia', 'Raio e recarga']),
    armas: ['cajado', 'varinha', 'orbe'], armadura: 'tecido',
  },
  natispirito: {
    id: 'natispirito', nome: 'Natispírito', cor: '#35b8a0',
    resumo: 'Combate marcial alimentado pela energia vital.',
    atributos: attr(11, 13, 8, 10), atributoPrincipal: 'destreza',
    recurso: rec('Essência', '#4fe0b0', 30, 2, 10, 2, 5, 'Acumula a cada golpe corpo a corpo.'),
    habilidades: [
      h('Presa da Serpente', 'Estocada venenosa.', 15, 0, 1.3, 'veneno', ['veneno', 4]),
      h('Salto do Jaguar', 'Investida flamejante.', 20, 6, 1.6, 'fogo'),
      h('Garra da Águia', 'Penas elétricas em linha.', 25, 4, 1.4, 'raio'),
      h('Pele do Gorila', 'Endurece o corpo.', 30, 16, 0, 'nenhum', ['protegido', 8]),
      h('Pulso Vital', 'Onda que fere e cura você.', 35, 10, 1.2, 'sagrado', ['regeneracao', 5]),
      h('Avatar Espiritual', 'Os quatro espíritos juntos.', 70, 40, 3.0, 'sagrado', ['fortalecido', 10]),
    ],
    passivas: ramos(['Serpente e Jaguar', 'Ofensiva'], ['Gorila', 'Resistência'], ['Águia', 'Mobilidade']),
    armas: ['lança', 'bastão', 'glaive'], armadura: 'couro',
  },
  paladino: {
    id: 'paladino', nome: 'Paladino', cor: '#e8c86a',
    resumo: 'Protetor sagrado: auras, escudo e cura.',
    atributos: attr(12, 7, 10, 14), atributoPrincipal: 'vitalidade',
    recurso: rec('Fé', '#ffe28a', 50, 3, 6, 5, 3, 'Cresce ao atacar e ao resistir.'),
    habilidades: [
      h('Julgamento', 'Martelada sagrada.', 15, 0, 1.4, 'sagrado'),
      h('Aura de Proteção', 'Defesa para o grupo.', 25, 20, 0, 'nenhum', ['protegido', 15]),
      h('Luz Restauradora', 'Cura a si e aos aliados.', 30, 6, 0, 'nenhum', ['regeneracao', 4]),
      h('Escudo Vingador', 'Arremessa o escudo.', 20, 7, 1.3, 'sagrado', ['atordoamento', 1]),
      h('Consagração', 'Chão sagrado que queima inimigos.', 35, 12, 0.5, 'sagrado', ['queimadura', 6]),
      h('Bastião Divino', 'Proteção máxima por instantes.', 60, 60, 0, 'nenhum', ['invulneravel', 6]),
    ],
    passivas: ramos(['Guardião', 'Bloqueio e vida'], ['Clérigo', 'Cura e suporte'], ['Inquisidor', 'Dano sagrado']),
    armas: ['espada', 'maça', 'escudo'], armadura: 'placas',
  },
  bruxo: {
    id: 'bruxo', nome: 'Bruxo', cor: '#a8508f',
    resumo: 'Maldições, drenagem de vida e demônios menores.',
    atributos: attr(7, 8, 15, 11), atributoPrincipal: 'inteligencia',
    recurso: rec('Essência', '#d05ad0', 50, 2, 4, 6, 8, 'Alimenta-se de dor e de mortes.'),
    habilidades: [
      h('Seta Sombria', 'Projétil de sombra.', 15, 0, 1.5, 'sombra'),
      h('Maldição da Fraqueza', 'Inimigos causam menos dano.', 20, 10, 0, 'nenhum', ['enfraquecido', 10]),
      h('Drenar Vida', 'Feixe que cura o bruxo.', 25, 5, 1.2, 'sombra', ['regeneracao', 3]),
      h('Invocar Diabrete', 'Demônio menor atirador.', 35, 20, 0.7, 'fogo'),
      h('Agonia', 'Dano crescente ao longo do tempo.', 20, 3, 0.5, 'sombra', ['agonia', 10]),
      h('Portal Infernal', 'Chuva de fogo demoníaco.', 65, 40, 3.2, 'fogo', ['queimadura', 4]),
    ],
    passivas: ramos(['Aflição', 'Maldições'], ['Parasita', 'Drenagem'], ['Demonologia', 'Demônios']),
    armas: ['adaga', 'varinha', 'grimório', 'cajado'], armadura: 'tecido',
  },
  cacador: {
    id: 'cacador', nome: 'Caçador de Demônios', cor: '#b04a62',
    resumo: 'Arqueiro de longo alcance, armadilhas e esquivas.',
    atributos: attr(8, 16, 8, 9), atributoPrincipal: 'destreza',
    recurso: rec('Foco', '#ff8a5c', 60, 6, 6, -4, 4, 'Cresce à distância; cai ao ser atingido.'),
    habilidades: [
      h('Tiro Perfurante', 'Flecha que atravessa.', 20, 0, 1.6, 'fisico'),
      h('Chuva de Flechas', 'Saraivada em área.', 40, 8, 2.0, 'fisico'),
      h('Cambalhota', 'Esquiva rápida.', 10, 5, 0, 'nenhum'),
      h('Armadilha Explosiva', 'Explode ao ser pisada.', 30, 7, 1.9, 'fogo'),
      h('Flecha Gélida', 'Congela o alvo.', 25, 9, 1.1, 'gelo', ['congelamento', 1.5]),
      h('Marca do Caçador', 'Enfraquece a presa.', 15, 15, 0, 'nenhum', ['enfraquecido', 10]),
    ],
    passivas: ramos(['Atirador', 'Crítico'], ['Armadilheiro', 'Armadilhas'], ['Vingador', 'Esquiva']),
    armas: ['arco', 'besta', 'aljava'], armadura: 'couro',
  },
  monge: {
    id: 'monge', nome: 'Monge', cor: '#e88f3a',
    resumo: 'Combos ágeis, equilibrando ataque e defesa.',
    atributos: attr(10, 14, 8, 10), atributoPrincipal: 'destreza',
    recurso: rec('Foco', '#ffb347', 0, -1, 12, 0, 6, 'Acumula em combos; dissipa fora de combate.'),
    habilidades: [
      h('Punho Triplo', 'Combo de três golpes.', 15, 0, 1.5, 'fisico'),
      h('Chute Ciclone', 'Gira atingindo ao redor.', 30, 4, 1.3, 'fisico'),
      h('Palma Trovejante', 'Atordoa o alvo.', 25, 8, 1.2, 'raio', ['atordoamento', 2]),
      h('Passo do Vento', 'Avança velozmente.', 15, 6, 0.6, 'fisico'),
      h('Postura Serena', 'Defesa e recuperação.', 30, 18, 0, 'nenhum', ['protegido', 6], ['regeneracao', 6]),
      h('Sete Golpes', 'Sequência relâmpago.', 60, 30, 3.5, 'sagrado'),
    ],
    passivas: ramos(['Punho', 'Combos'], ['Maré', 'Defesa e cura'], ['Vento', 'Velocidade']),
    armas: ['manoplas', 'bastão'], armadura: 'tecido',
  },
  cruzado: {
    id: 'cruzado', nome: 'Cruzado', cor: '#b9bfc9',
    resumo: 'Guerreiro pesado, armas de duas mãos e impacto.',
    atributos: attr(15, 7, 7, 13), atributoPrincipal: 'forca',
    recurso: rec('Fúria Sagrada', '#ffd060', 0, -1.5, 9, 6, 4, 'Nasce do impacto dado e recebido.'),
    habilidades: [
      h('Talho Pesado', 'Golpe amplo à frente.', 20, 0, 2.1, 'fisico'),
      h('Investida', 'Carrega e derruba.', 20, 9, 1.4, 'fisico', ['atordoamento', 1.5]),
      h('Fenda Celeste', 'Onda de choque em linha.', 35, 7, 1.9, 'sagrado'),
      h('Voto de Ferro', 'Reduz o dano recebido.', 25, 20, 0, 'nenhum', ['protegido', 10]),
      h('Martelo do Céu', 'Impacto em área.', 45, 15, 2.8, 'sagrado', ['lentidao', 4]),
      h('Cruzada', 'Estado de guerra santa.', 60, 50, 0, 'nenhum', ['fortalecido', 12]),
    ],
    passivas: ramos(['Ruína', 'Armas de duas mãos'], ['Penitente', 'Armadura'], ['Zelo', 'Fúria e velocidade']),
    armas: ['espada de duas mãos', 'martelo de duas mãos', 'alabarda'], armadura: 'placas',
  },
};

export const LISTA_CLASSES: Classe[] = Object.values(CLASSES);

export function ehClasse(v: unknown): v is IdClasse {
  return typeof v === 'string' && Object.hasOwn(CLASSES, v);
}
