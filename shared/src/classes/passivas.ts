/**
 * Árvores de passivas: 3 ramos por classe, 4 nós por ramo.
 * Os três primeiros aceitam 10 pontos; o último (ápice) aceita 1.
 * Formato: [nome, bônus por ponto, valor].
 */
import type { IdBonus } from '../itens';
import type { IdClasse } from './tipos';

export interface NoPassivo {
  id: string;
  nome: string;
  ramo: number;
  bonus: IdBonus;
  valor: number;
  max: number;
  /** Pontos já gastos no ramo para liberar. */
  requer: number;
}

type No = [string, IdBonus, number];
type Ramo = [No, No, No, No];

const ARVORES: Record<IdClasse, [Ramo, Ramo, Ramo]> = {
  barbaro: [
    [['Lâmina Suja', 'continuo', 4], ['Olho Vermelho', 'critico', 0.8], ['Corte Fundo', 'danoFisico', 1.5], ['Banho de Sangue', 'danoCritico', 40]],
    [['Couro Grosso', 'vidaPct', 1.5], ['Cicatrizes', 'armadura', 1], ['Teimosia', 'resistencia', 1.2], ['Não Cai', 'vidaPct', 20]],
    [['Voz de Trovão', 'recurso', 3], ['Ímpeto', 'velAtaque', 1.5], ['Marcha', 'velocidade', 0.8], ['Senhor da Guerra', 'dano', 15]],
  ],
  druida: [
    [['Garras', 'danoFisico', 1.5], ['Pelagem', 'armadura', 1], ['Instinto', 'velAtaque', 1.5], ['Fera Interior', 'vidaPct', 20]],
    [['Uivo', 'servos', 4], ['Laço da Matilha', 'vida', 8], ['Faro', 'critico', 0.7], ['Alfa', 'servos', 40]],
    [['Vento Norte', 'danoRaio', 2], ['Seiva Forte', 'recurso', 3], ['Raiz Funda', 'recarga', 0.8], ['Olho da Tormenta', 'dano', 15]],
  ],
  necromante: [
    [['Ossos Firmes', 'servos', 4], ['Chamado', 'recarga', 0.8], ['Oferenda', 'recurso', 3], ['Rei dos Mortos', 'servos', 45]],
    [['Veia Aberta', 'danoSombra', 2], ['Pacto Rubro', 'roubo', 0.3], ['Coágulo', 'vidaPct', 1.5], ['Hemorragia', 'dano', 15]],
    [['Pestilência', 'danoVeneno', 2], ['Contágio', 'continuo', 4], ['Pele Morta', 'resistencia', 1.2], ['Praga Final', 'continuo', 50]],
  ],
  renegado: [
    [['Ponto Fraco', 'critico', 1], ['Fio de Navalha', 'danoCritico', 4], ['Mão Leve', 'velAtaque', 1.5], ['Golpe de Misericórdia', 'danoCritico', 50]],
    [['Mecanismo', 'armadilha', 5], ['Toxinas', 'continuo', 4], ['Prontidão', 'recarga', 0.8], ['Campo Minado', 'armadilha', 60]],
    [['Pés Ligeiros', 'velocidade', 1], ['Reflexo', 'esquiva', 0.8], ['Fôlego', 'recurso', 3], ['Intocável', 'esquiva', 10]],
  ],
  mago: [
    [['Combustão', 'danoFogo', 2], ['Brasa Lenta', 'continuo', 4], ['Foco Ardente', 'critico', 0.8], ['Inferno', 'danoFogo', 25]],
    [['Frio Cortante', 'danoGelo', 2], ['Pele de Gelo', 'armadura', 1], ['Calma', 'vidaPct', 1.5], ['Zero Absoluto', 'resistencia', 15]],
    [['Voltagem', 'danoRaio', 2], ['Circuito', 'recarga', 1], ['Corrente Contínua', 'recurso', 3], ['Sobrecarga', 'recarga', 12]],
  ],
  natispirito: [
    [['Presa', 'danoVeneno', 2], ['Brasa do Jaguar', 'danoFogo', 2], ['Bote', 'critico', 0.8], ['Caçada', 'dano', 15]],
    [['Punho de Pedra', 'armadura', 1], ['Peito Largo', 'vidaPct', 1.5], ['Paciência', 'resistencia', 1.2], ['Montanha', 'vidaPct', 20]],
    [['Asas', 'velocidade', 1], ['Voo Rasante', 'velAtaque', 1.5], ['Vento nas Penas', 'esquiva', 0.7], ['Tempestade', 'danoRaio', 25]],
  ],
  paladino: [
    [['Escudo Alto', 'bloqueio', 1], ['Firmeza', 'vidaPct', 1.5], ['Voto', 'armadura', 1], ['Baluarte', 'bloqueio', 12]],
    [['Mãos que Curam', 'cura', 3], ['Prece', 'recurso', 3], ['Graça', 'recarga', 0.8], ['Milagre', 'cura', 40]],
    [['Veredito', 'danoSagrado', 2], ['Zelo Ardente', 'continuo', 4], ['Olhar Severo', 'critico', 0.8], ['Sentença', 'danoSagrado', 25]],
  ],
  bruxo: [
    [['Praguejar', 'continuo', 4], ['Sussurros', 'danoSombra', 2], ['Tormento', 'recarga', 0.8], ['Maldição Maior', 'continuo', 50]],
    [['Fome', 'roubo', 0.3], ['Sangue Alheio', 'vidaPct', 1.5], ['Banquete', 'cura', 3], ['Parasita', 'roubo', 4]],
    [['Pacto Menor', 'servos', 4], ['Fogo Vil', 'danoFogo', 2], ['Tributo', 'recurso', 3], ['Arquidemônio', 'servos', 45]],
  ],
  cacador: [
    [['Mira', 'critico', 1], ['Ponta de Aço', 'danoFisico', 1.5], ['Tiro no Olho', 'danoCritico', 4], ['Um Tiro Só', 'danoCritico', 50]],
    [['Pólvora', 'armadilha', 5], ['Mecha Curta', 'danoFogo', 2], ['Reposição', 'recarga', 0.8], ['Terra Arrasada', 'armadilha', 60]],
    [['Rolamento', 'esquiva', 0.8], ['Passo Leve', 'velocidade', 1], ['Rancor', 'dano', 1], ['Vingança', 'velAtaque', 15]],
  ],
  monge: [
    [['Nós dos Dedos', 'danoFisico', 1.5], ['Cadência', 'velAtaque', 1.5], ['Ponto Vital', 'critico', 0.8], ['Mil Punhos', 'velAtaque', 20]],
    [['Respiração', 'cura', 3], ['Corpo de Bambu', 'vidaPct', 1.5], ['Fluxo', 'resistencia', 1.2], ['Maré Alta', 'cura', 40]],
    [['Brisa', 'velocidade', 1], ['Folha ao Vento', 'esquiva', 0.8], ['Harmonia', 'recurso', 3], ['Vendaval', 'esquiva', 10]],
  ],
  cruzado: [
    [['Peso da Lâmina', 'danoFisico', 1.5], ['Esmagar', 'danoCritico', 4], ['Juízo', 'danoSagrado', 2], ['Ruína', 'dano', 18]],
    [['Aço Velho', 'armadura', 1], ['Penitência', 'vidaPct', 1.5], ['Jejum', 'resistencia', 1.2], ['Mártir', 'armadura', 12]],
    [['Fervor', 'recurso', 3], ['Marcha Santa', 'velocidade', 0.8], ['Ira Justa', 'velAtaque', 1.5], ['Cruzada Eterna', 'recarga', 12]],
  ],
};

export const PASSIVAS = Object.fromEntries(
  Object.entries(ARVORES).map(([classe, ramos]) => [
    classe,
    ramos.flatMap((nos, ramo) => nos.map(([nome, bonus, valor], k): NoPassivo => ({
      id: `${ramo}-${k}`, nome, ramo, bonus, valor, max: k === 3 ? 1 : 10, requer: [0, 5, 10, 20][k]!,
    }))),
  ]),
) as Record<IdClasse, NoPassivo[]>;

/** Devolve o motivo pelo qual o ponto não pode ser gasto, ou null. */
export function podeAprender(classe: IdClasse, passivas: Record<string, number>, pontos: number, id: string): string | null {
  const no = PASSIVAS[classe].find((n) => n.id === id);
  if (!no) return 'Passiva inexistente';
  if (pontos < 1) return 'Sem pontos de habilidade';
  if ((passivas[id] ?? 0) >= no.max) return 'Já está no máximo';
  const gastos = PASSIVAS[classe].reduce((s, n) => s + (n.ramo === no.ramo ? passivas[n.id] ?? 0 : 0), 0);
  return gastos < no.requer ? `Requer ${no.requer} pontos no ramo` : null;
}
