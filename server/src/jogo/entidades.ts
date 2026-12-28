import {
  ATAQUES_BASICOS, CLASSES, CRIATURAS, calcularFicha, danoCriatura, fatorAtaque, fatorVelocidade, incapacitado, vidaCriatura,
  type AtaqueBasico, type Classe, type Entidade, type Ficha, type IdCriatura, type Item, type ItemChao, type MensagemServidor, type Ninho,
  type Personagem, type Ponto, type Resistencias, type Status, type TipoCriatura,
} from '@jogo/shared';
import type { Grupo } from './grupos';
import type { Carta } from './leilao';
import type { Troca } from './trocas';

/** Canal de saída de um jogador (o WebSocket, ou um dublê nos testes). */
export interface Conexao {
  enviar(mensagem: MensagemServidor): void;
  encerrar(): void;
}

export interface EfeitoAtivo {
  inicio: number;
  ate: number;
  /** Poder de quem aplicou, base do dano contínuo. */
  poder: number;
  fonte: Combatente;
}

let sequencia = 0;

/** Tudo que tem vida e pode lutar. Tempos em segundos do relógio do mundo. */
export abstract class Combatente {
  abstract readonly id: string;
  abstract readonly nome: string;
  abstract readonly nivel: number;
  abstract readonly equipe: 'herois' | 'monstros';
  abstract readonly ataque: AtaqueBasico;
  abstract readonly resistencias: Resistencias;
  x = 0;
  y = 0;
  vida = 1;
  vidaMax = 1;
  critico = 0.05;
  danoCritico = 1.5;
  esquiva = 0;
  bloqueio = 0;
  caminho: Ponto[] = [];
  proximoAtaque = 0;
  proximoCaminho = 0;
  combateAte = 0;
  readonly status = new Map<Status, EfeitoAtivo>();
  /** Controle de envio: só vai para a rede o que mudou. */
  serial = '';
  tickMudou = 0;

  protected abstract velocidadeBase(): number;
  protected abstract danoBase(): number;
  abstract publico(): Entidade;

  readonly tem = (s: Status) => this.status.has(s);
  get vivo() {
    return this.vida > 0;
  }
  get incapaz() {
    return incapacitado(this.tem);
  }
  velocidade() {
    return this.velocidadeBase() * fatorVelocidade(this.tem);
  }
  /** Poder atual, com buffs e debuffs. */
  poder() {
    return this.danoBase() * fatorAtaque(this.tem);
  }
  distancia(p: Ponto) {
    return Math.hypot(p.x - this.x, p.y - this.y);
  }
  protected basico() {
    return {
      id: this.id, nome: this.nome, nivel: this.nivel, x: this.x, y: this.y,
      vida: Math.ceil(this.vida), vidaMax: this.vidaMax, status: [...this.status.keys()],
    };
  }
}

/** O que o jogador pretende fazer assim que chegar ao alcance. */
export type Intencao = { t: 'atacar'; alvo: Criatura } | { t: 'habilidade'; i: number; alvo: Criatura } | null;

export class Jogador extends Combatente {
  readonly equipe = 'herois';
  readonly classe: Classe;
  ataque!: AtaqueBasico;
  resistencias!: Resistencias;
  /** Números finais, recalculados quando itens, pontos ou nível mudam. */
  ficha!: Ficha;
  /** Pede o envio da ficha (e o reanúncio aos vizinhos) no próximo tick. */
  fichaMudou = false;
  anunciar = false;
  grupo: Grupo | null = null;
  troca: Troca | null = null;
  correio: Carta[] = [];
  loja: { itens: Item[]; ate: number; nivel: number } | null = null;
  /** Saque pessoal no chão da zona atual. */
  chao: (ItemChao & { ate: number })[] = [];
  chaoMudou = false;
  proximoChat = 0;
  proximoRetorno = 0;
  recurso: number;
  recursoEnviado = -1;
  intencao: Intencao = null;
  /** Instante em que cada habilidade volta (índice 6 = poção). */
  readonly recargas = [0, 0, 0, 0, 0, 0, 0];
  proximaHabilidade = 0;
  proximaViagem = 0;
  /** Entidades que este cliente conhece. */
  readonly visiveis = new Set<string>();

  constructor(
    readonly contaId: string,
    readonly personagem: Personagem,
    readonly conexao: Conexao,
  ) {
    super();
    this.classe = CLASSES[personagem.classe];
    this.recurso = this.classe.recurso.inicial;
    this.x = personagem.x;
    this.y = personagem.y;
    this.recalcular();
    this.vida = Math.min(personagem.vida ?? this.vidaMax, this.vidaMax);
  }

  recalcular(): void {
    const f = (this.ficha = calcularFicha(this.personagem));
    this.ataque = { ...ATAQUES_BASICOS[this.classe.id], intervalo: f.intervaloAtaque };
    this.resistencias = f.resistencias;
    this.critico = f.critico;
    this.danoCritico = f.danoCritico;
    this.esquiva = f.esquiva;
    this.bloqueio = f.bloqueio;
    this.vidaMax = f.vidaMax;
    this.vida = Math.min(this.vida, f.vidaMax);
    this.fichaMudou = this.anunciar = true;
  }

  avisar(msg: string): void {
    this.conexao.enviar({ t: 'aviso', msg });
  }

  get id() {
    return this.personagem.id;
  }
  get nome() {
    return this.personagem.nome;
  }
  get nivel() {
    return this.personagem.nivel;
  }
  protected velocidadeBase() {
    return this.ficha.velocidade;
  }
  protected danoBase() {
    return this.ficha.poder;
  }
  publico(): Entidade {
    return { ...this.basico(), papel: 'jogador', classe: this.classe.id };
  }
  ganharRecurso(v: number) {
    if (v > 0) v *= 1 + this.ficha.bonus.recurso / 100;
    this.recurso = Math.max(0, Math.min(this.recurso + v, this.classe.recurso.maximo));
  }
}

export class Criatura extends Combatente {
  readonly id = `c${++sequencia}`;
  readonly tipo: TipoCriatura;
  readonly ataque: AtaqueBasico;
  readonly equipe: 'herois' | 'monstros';
  alvo: Combatente | null = null;
  casa: Ponto;
  /** Preenchidos só em invocações. */
  dono: Jogador | null = null;
  expira = Infinity;
  poderInvocacao = 0;
  efeitosInvocacao: { status: Status; duracao: number }[] = [];
  ninho: Ninho | null = null;
  readonly elite: boolean;
  /** Chamado por um chefe: não dá recompensa. */
  capangaDe: Criatura | null = null;
  proximoEspecial = 0;
  especiais = 0;

  constructor(
    readonly especie: IdCriatura,
    readonly nivel: number,
    pos: Ponto,
    dono: Jogador | null = null,
    o: { elite?: boolean; fatorVida?: number } = {},
  ) {
    super();
    this.elite = o.elite ?? false;
    const t = (this.tipo = CRIATURAS[especie]);
    this.ataque = { alcance: t.alcance, intervalo: t.intervalo, dano: 1, tipo: t.tipo };
    this.equipe = dono ? 'herois' : 'monstros';
    this.dono = dono;
    this.casa = { x: pos.x, y: pos.y };
    this.x = pos.x;
    this.y = pos.y;
    const servos = dono ? 1 + dono.ficha.bonus.servos / 100 : 1;
    this.vida = this.vidaMax = Math.round(vidaCriatura(t, nivel) * servos * (this.elite ? 2.6 : 1) * (o.fatorVida ?? 1));
  }

  get nome() {
    return this.elite ? `${this.tipo.nome} de Elite` : this.tipo.nome;
  }
  get resistencias() {
    return this.tipo.resistencias;
  }
  protected velocidadeBase() {
    return this.tipo.velocidade;
  }
  protected danoBase() {
    return this.dono ? this.poderInvocacao : danoCriatura(this.tipo, this.nivel) * (this.elite ? 1.35 : 1);
  }
  publico(): Entidade {
    return { ...this.basico(), papel: this.dono ? 'aliado' : 'monstro', criatura: this.especie, ...(this.elite && { elite: true }) };
  }
}
