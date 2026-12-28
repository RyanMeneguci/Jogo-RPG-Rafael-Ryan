import { randomInt, randomUUID } from 'node:crypto';
import {
  ALCANCE_NPC, ESPACOS_INVENTARIO, NIVEL_MAXIMO, ZONAS, acharCaminho, chaveDeNome, ehMasmorra, gerarItem, idMasmorra, obterZona,
  posicaoLivre, xpCriatura, type Atributos, type Item, type MensagemCliente, type PapelNpc, type Personagem, type Ponto,
} from '@jogo/shared';
import { Arena } from './arena';
import { Jogador, type Conexao, type Criatura } from './entidades';
import { Grupos } from './grupos';
import { usarHabilidade, usarPocao } from './habilidades';
import * as inv from './inventario';
import { Leilao, type Carta, type Lancamento } from './leilao';
import { comandoMissao, contarAbate } from './missoes';
import { Trocas } from './trocas';

export type { Conexao, Jogador } from './entidades';

export interface Progresso {
  zona: string;
  x: number;
  y: number;
  vida: number | null;
  ouro: number;
  nivel: number;
  xp: number;
  atributos: Atributos;
  pontosAtributo: number;
  pontosHabilidade: number;
  /** Inventário, equipamento, passivas e missões, em JSON. */
  dados: string;
}
export type Gravar = (progressos: { id: string; p: Progresso }[], lancamentos: Lancamento[]) => Promise<void>;

type Comando = Exclude<MensagemCliente, { t: 'entrar' } | { t: 'ping' }>;

/** Durante uma troca o inventário fica congelado. */
const MEXE_NO_INVENTARIO: ReadonlySet<Comando['t']> = new Set([
  'pegar', 'equipar', 'desequipar', 'moverItem', 'descartar', 'comprar', 'vender', 'reparar', 'melhorar', 'reiniciar', 'anunciar', 'leilao', 'missao',
]);
const RECARGA_RETORNO = 30;
/** Tempo que uma masmorra vazia espera por quem morreu ou caiu. */
const ESPERA_MASMORRA = 180;
const TEMPO_ITEM_CHAO = 180;
const ALCANCE_PEGAR = 2.5;

/** Conjunto das zonas. Cuida de entrada, saída, viagens, recompensas, vida social e gravação. */
export class Mundo {
  /** Relógio único da simulação, em segundos. */
  readonly relogio = { agora: 0 };
  readonly arenas = new Map<string, Arena>();
  readonly leilao: Leilao;
  readonly grupos: Grupos;
  readonly trocas: Trocas;
  private jogadores = new Map<string, Jogador>();
  private proximaRotina = 0;

  // Gravação: o que falta escrever, sempre em lotes coerentes.
  private salvos = new Map<string, string>();
  private pendentes = new Map<string, Progresso>();
  private gravando = new Set<string>();
  private lancamentos: Lancamento[] = [];
  private cadeia: Promise<void> = Promise.resolve();

  constructor(private readonly escrever: Gravar) {
    for (const zona of Object.values(ZONAS)) this.arenas.set(zona.id, new Arena(zona, this.relogio));
    const porNome = (nome: string) => {
      const chave = chaveDeNome(nome);
      return [...this.jogadores.values()].find((j) => chaveDeNome(j.nome) === chave);
    };
    this.grupos = new Grupos(this.relogio, porNome);
    this.trocas = new Trocas(this.relogio, porNome, () => void this.gravar());
    this.leilao = new Leilao((id) => this.jogadores.get(id), (l) => this.lancamentos.push(l));
    this.porNome = porNome;
  }
  private readonly porNome: (nome: string) => Jogador | undefined;

  estaOnline(personagemId: string): boolean {
    return this.jogadores.has(personagemId);
  }

  // ---------- Entrada e saída ----------

  /** Derruba a conexão anterior da conta, salvando o progresso antes. */
  async desconectarConta(contaId: string): Promise<void> {
    for (const j of this.jogadores.values()) {
      if (j.contaId !== contaId) continue;
      j.conexao.enviar({ t: 'erro', codigo: 'substituido', msg: 'Sua conta entrou em outro lugar' });
      j.conexao.encerrar();
      await this.remover(j);
    }
  }

  entrar(contaId: string, personagem: Personagem, conexao: Conexao, correio: Carta[] = []): Jogador {
    const zona = ZONAS[personagem.zona] ?? ZONAS['cidade']!;
    // Posição salva inválida (mapa mudou) volta ao ponto inicial.
    if (zona.id !== personagem.zona || !posicaoLivre(zona, personagem.x, personagem.y)) {
      Object.assign(personagem, { zona: zona.id, x: zona.inicio.x, y: zona.inicio.y });
    }
    const jogador = new Jogador(contaId, personagem, conexao);
    inv.prepararInventario(jogador);
    jogador.recalcular();
    if (personagem.vida === null) jogador.vida = jogador.vidaMax;
    jogador.correio = correio;
    this.jogadores.set(personagem.id, jogador);
    this.colocar(jogador, zona.id, personagem);
    this.leilao.recolher(jogador);
    return jogador;
  }

  async remover(jogador: Jogador): Promise<void> {
    // Uma conexão antiga não pode remover a sessão nova do mesmo personagem.
    if (this.jogadores.get(jogador.id) !== jogador) return;
    this.trocas.encerrar(jogador, 'Troca cancelada: jogador saiu');
    this.grupos.sair(jogador);
    this.coletar(jogador);
    this.jogadores.delete(jogador.id);
    this.arenaDe(jogador).remover(jogador);
    this.salvos.delete(jogador.id);
    await this.gravar();
  }

  // ---------- Comandos ----------

  comando(j: Jogador, m: Comando): void {
    const arena = this.arenaDe(j);
    // Conversa e grupo funcionam mesmo caído.
    if (m.t === 'chat') return this.falar(j, m.canal, m.para, m.msg);
    if (m.t === 'grupo') return this.grupos.comando(j, m.acao, m.nome);
    if (m.t === 'renascer') {
      if (!j.vivo) {
        j.vida = j.vidaMax;
        j.recurso = j.classe.recurso.inicial;
        this.viajar(j, 'cidade', ZONAS['cidade']!.inicio);
      }
      return;
    }
    if (!j.vivo) return;
    if (j.troca && MEXE_NO_INVENTARIO.has(m.t)) return j.avisar('Termine a troca primeiro');

    let recusa: string | null = null;
    switch (m.t) {
      case 'mover':
        j.intencao = null;
        if (!j.incapaz) j.caminho = acharCaminho(arena.zona, j, this.limitarDestino(j, arena, m));
        break;
      case 'parar':
        j.intencao = null;
        j.caminho = [];
        break;
      case 'atacar': {
        const alvo = [...arena.criaturas].find((c) => c.id === m.id && !c.dono);
        // Repetir o clique no mesmo alvo não interrompe a perseguição em andamento.
        if (alvo && j.visiveis.has(alvo.id) && !(j.intencao?.t === 'atacar' && j.intencao.alvo === alvo)) {
          j.intencao = { t: 'atacar', alvo };
          j.proximoCaminho = 0;
        }
        break;
      }
      case 'habilidade':
        usarHabilidade(arena, j, m.i, m);
        break;
      case 'pocao':
        usarPocao(arena, j);
        break;
      case 'retornar':
        recusa = this.retornar(j, arena);
        break;
      case 'pegar':
        recusa = this.pegar(j, m.id);
        break;
      case 'equipar':
        recusa = inv.equipar(j, m.i);
        break;
      case 'desequipar':
        recusa = inv.desequipar(j, m.slot);
        break;
      case 'moverItem':
        recusa = inv.moverItem(j, m.de, m.para);
        break;
      case 'descartar':
        recusa = inv.descartar(j, m.i);
        break;
      case 'atributo':
        recusa = inv.gastarAtributo(j, m.a, m.n);
        break;
      case 'passiva':
        recusa = inv.aprender(j, m.id);
        break;
      case 'loja':
      case 'comprar':
      case 'vender':
        recusa = this.longeDe(j, 'mercador');
        if (recusa) break;
        if (m.t === 'comprar') recusa = inv.comprar(j, m.id, this.relogio.agora);
        else if (m.t === 'vender') recusa = inv.vender(j, m.i);
        if (m.t !== 'vender') j.conexao.enviar({ t: 'loja', itens: inv.estoque(j, this.relogio.agora) });
        break;
      case 'reparar':
        recusa = this.longeDe(j, 'ferreiro') ?? inv.reparar(j);
        break;
      case 'melhorar':
        recusa = this.longeDe(j, 'ferreiro') ?? inv.melhorar(j, m.slot);
        break;
      case 'curar':
        recusa = this.longeDe(j, 'curandeiro');
        if (!recusa) arena.curar(j, j.vidaMax);
        break;
      case 'reiniciar':
        recusa = this.longeDe(j, 'curandeiro') ?? inv.reiniciarPontos(j);
        break;
      case 'missao':
        // Abandonar pode ser feito de qualquer lugar.
        recusa = (m.acao === 'abandonar' ? null : this.longeDe(j, 'missoes'))
          ?? comandoMissao(j, m.acao, m.id, (xp) => this.premiar(j, xp));
        break;
      case 'masmorra':
        recusa = this.longeDe(j, 'masmorra') ?? this.descer(j, m.nivel);
        break;
      case 'troca':
        this.trocas.comando(j, m.acao, m.nome);
        break;
      case 'oferta':
        this.trocas.ofertar(j, m.itens, m.ouro);
        break;
      case 'leilao':
      case 'anunciar':
        recusa = this.longeDe(j, 'leiloeiro');
        if (recusa) break;
        if (m.t === 'anunciar') recusa = this.leilao.anunciar(j, m.i, m.preco);
        else if (m.acao === 'comprar') recusa = this.leilao.comprar(j, m.id);
        else if (m.acao === 'cancelar') recusa = this.leilao.cancelar(j, m.id);
        this.leilao.listar(j);
    }
    if (recusa) j.avisar(recusa);
  }

  private falar(j: Jogador, canal: 'global' | 'grupo' | 'sussurro', para: string, bruto: string): void {
    // Caracteres de controle fora; espaços repetidos viram um só.
    const msg = bruto.replace(/[\p{C}\s]+/gu, ' ').trim();
    if (!msg) return;
    if (this.relogio.agora < j.proximoChat) return j.avisar('Devagar com as mensagens');
    j.proximoChat = this.relogio.agora + 0.8;
    if (canal === 'sussurro') {
      const alvo = this.porNome(para);
      if (!alvo || alvo === j) return j.avisar('Jogador não encontrado');
      alvo.conexao.enviar({ t: 'chat', canal, de: j.nome, msg });
      j.conexao.enviar({ t: 'chat', canal, de: `para ${alvo.nome}`, msg });
      return;
    }
    if (canal === 'grupo' && !j.grupo) return j.avisar('Você não tem grupo');
    const ouvintes = canal === 'grupo' ? j.grupo!.membros : this.jogadores.values();
    for (const o of ouvintes) o.conexao.enviar({ t: 'chat', canal, de: j.nome, msg });
  }

  private longeDe(j: Jogador, papel: PapelNpc): string | null {
    const npc = this.arenaDe(j).zona.npcs.find((n) => n.papel === papel);
    return npc && j.distancia(npc) <= ALCANCE_NPC ? null : 'Chegue mais perto';
  }

  private pegar(j: Jogador, id: string): string | null {
    const s = j.chao.find((c) => c.id === id);
    if (!s) return null;
    if (j.distancia(s) > ALCANCE_PEGAR) return 'Muito longe';
    if (!inv.guardar(j, s.item)) return `Inventário cheio (${ESPACOS_INVENTARIO} espaços)`;
    j.chao = j.chao.filter((c) => c !== s);
    j.chaoMudou = true;
    return null;
  }

  private retornar(j: Jogador, arena: Arena): string | null {
    const { agora } = this.relogio;
    if (arena.zona.segura) return 'Você já está na cidade';
    if (agora < j.combateAte) return 'Não dá para retornar em combate';
    if (agora < j.proximoRetorno) return `Retorno pronto em ${Math.ceil(j.proximoRetorno - agora)} s`;
    j.proximoRetorno = agora + RECARGA_RETORNO;
    this.viajar(j, 'cidade', ZONAS['cidade']!.inicio);
    return null;
  }

  // ---------- Masmorras ----------

  private descer(j: Jogador, nivel: number): string | null {
    if (nivel > j.nivel + 3) return `Nível máximo para você: ${Math.min(j.nivel + 3, NIVEL_MAXIMO)}`;
    // Reaproveita a masmorra aberta pelo grupo (ou pela própria pessoa, se morreu lá).
    const donos = j.grupo?.membros ?? [j];
    let arena = [...this.arenas.values()].find((a) =>
      a.donos.some((d) => donos.some((m) => m.id === d)) && a.temChefe() && (j.grupo ? a.jogadores.size > 0 : true) &&
      (a.jogadores.size > 0 || a.zona.id.endsWith(`:${nivel}`)));
    if (arena && arena.nivel > j.nivel + 10) return 'A masmorra do grupo é perigosa demais para você';
    if (!arena) {
      const zona = obterZona(idMasmorra(randomInt(2 ** 31), nivel))!;
      arena = new Arena(zona, this.relogio, 1 + (donos.length - 1) * 0.6);
      arena.nivel = nivel;
      arena.vaziaDesde = this.relogio.agora;
      this.arenas.set(zona.id, arena);
    }
    if (!arena.donos.includes(j.id)) arena.donos.push(j.id);
    this.viajar(j, arena.zona.id, arena.zona.inicio);
    return null;
  }

  // ---------- Recompensas ----------

  private recompensar(arena: Arena, c: Criatura, autor: Jogador): void {
    const time = (autor.grupo?.membros ?? [autor]).filter((m) => m.vivo && arena.jogadores.has(m) && m.distancia(c) <= 20);
    // Em grupo cada um recebe um pouco menos por abate, mas o total é maior.
    const parte = time.length > 1 ? (1 + 0.25 * (time.length - 1)) / time.length : 1;
    for (const j of time) {
      contarAbate(j, c);
      this.premiar(j, xpCriatura(c.tipo, c.nivel, j.nivel, c.elite) * parte);
      const peso = c.tipo.chefe ? 15 : c.elite ? 4 : 1;
      if (peso > 1 || Math.random() < 0.6) {
        const ouro = Math.round((3 + c.nivel * 2) * (0.5 + Math.random()) * peso * parte * (1 + j.ficha.bonus.ouro / 100));
        j.personagem.ouro += ouro;
        j.fichaMudou = true;
      }
      const n = c.tipo.chefe ? 3 : c.elite ? 1 : Math.random() < 0.16 ? 1 : 0;
      for (let k = 0; k < n; k++) {
        this.derrubar(arena, j, c, gerarItem({
          id: randomUUID(), classe: j.classe.id, sorte: c.tipo.chefe ? 4 : c.elite ? 2 : 1,
          nivel: Math.max(1, Math.min(NIVEL_MAXIMO, c.nivel + randomInt(-1, 2))),
          minimo: c.tipo.chefe && k === 0 ? 'raro' : peso > 1 ? 'magico' : 'comum',
        }));
      }
    }
  }

  private derrubar(arena: Arena, j: Jogador, onde: Ponto, item: Item): void {
    j.chao.push({ id: item.id, item, ...arena.pontoLivrePerto(onde, 1), ate: this.relogio.agora + TEMPO_ITEM_CHAO });
    j.chaoMudou = true;
  }

  private premiar(j: Jogador, xp: number): void {
    if (inv.ganharXp(j, Math.max(1, Math.round(xp * (1 + j.ficha.bonus.xp / 100))))) {
      this.arenaDe(j).evento({ e: 'nivel', id: j.id, v: j.nivel }, j);
    }
  }

  // ---------- Simulação ----------

  /** Avança a simulação em `dt` segundos e transmite as mudanças. */
  tick(dt: number): void {
    this.relogio.agora += dt;
    const { agora } = this.relogio;
    for (const arena of this.arenas.values()) {
      arena.tick(dt);
      for (const { criatura, autor } of arena.abates.splice(0)) this.recompensar(arena, criatura, autor);
      for (const { jogador, portal } of arena.viagens.splice(0)) this.viajar(jogador, portal.destino, portal.chegada);
      if (ehMasmorra(arena.zona.id) && !arena.jogadores.size && agora - arena.vaziaDesde > ESPERA_MASMORRA) {
        this.arenas.delete(arena.zona.id);
      }
    }
    if (agora >= this.proximaRotina) {
      this.proximaRotina = agora + 1;
      this.rotina();
    }
    for (const j of this.jogadores.values()) {
      if (j.anunciar) this.arenaDe(j).reanunciar(j);
      if (j.fichaMudou) j.conexao.enviar({ t: 'ficha', personagem: j.personagem });
      if (j.chaoMudou) j.conexao.enviar({ t: 'chao', itens: j.chao.map(({ id, x, y, item }) => ({ id, x, y, item })) });
      j.anunciar = j.fichaMudou = j.chaoMudou = false;
    }
    for (const arena of this.arenas.values()) arena.transmitir();
  }

  /** Uma vez por segundo: grupos, trocas, leilão e itens esquecidos no chão. */
  private rotina(): void {
    const { agora } = this.relogio;
    for (const g of new Set([...this.jogadores.values()].flatMap((j) => j.grupo ?? []))) this.grupos.enviar(g);
    this.trocas.vigiar();
    this.leilao.expirar();
    for (const j of this.jogadores.values()) {
      const n = j.chao.length;
      if (!n) continue;
      j.chao = j.chao.filter((c) => c.ate > agora);
      if (j.chao.length !== n) j.chaoMudou = true;
    }
  }

  private arenaDe(j: Jogador): Arena {
    return this.arenas.get(j.personagem.zona)!;
  }

  private viajar(j: Jogador, zonaId: string, p: Ponto): void {
    this.arenaDe(j).remover(j);
    this.colocar(j, zonaId, p);
  }

  /** Posiciona o jogador na zona e envia tudo o que ele vê. */
  private colocar(j: Jogador, zonaId: string, p: Ponto): void {
    const arena = this.arenas.get(zonaId)!;
    j.x = p.x;
    j.y = p.y;
    Object.assign(j.personagem, { zona: zonaId, x: p.x, y: p.y, vida: Math.ceil(j.vida) });
    arena.adicionar(j);
    j.recursoEnviado = Math.floor(j.recurso);
    j.conexao.enviar({
      t: 'bemvindo',
      tempo: Date.now(),
      personagem: j.personagem,
      entidades: arena.visao(j),
      recurso: j.recursoEnviado,
      recargas: j.recargas.map((r) => Math.max(0, r - this.relogio.agora)),
    });
    j.fichaMudou = j.anunciar = false;
  }

  /** Limita o destino ao mapa e a uma distância máxima, o que também limita o custo do A*. */
  private limitarDestino(j: Jogador, { zona }: Arena, p: Ponto): Ponto {
    const limitar = (v: number, centro: number, max: number) => Math.min(Math.max(v, centro - 24, 0), centro + 24, max);
    return { x: limitar(p.x, j.x, zona.largura - 1), y: limitar(p.y, j.y, zona.altura - 1) };
  }

  // ---------- Gravação ----------

  /** Há progresso deste personagem que ainda não chegou ao banco? */
  temPendencia(personagemId: string): boolean {
    return this.pendentes.has(personagemId) || this.gravando.has(personagemId);
  }

  /** Grava tudo o que mudou. Chamadas simultâneas entram em fila. */
  gravar(): Promise<void> {
    return (this.cadeia = this.cadeia.then(() => this.descarregar()));
  }

  private coletar(j: Jogador): void {
    // Quem sai morto, ou de dentro de uma masmorra, volta na cidade.
    const cidade = ZONAS['cidade']!;
    const q = j.personagem;
    const lugar = j.vivo && !ehMasmorra(q.zona) ? { zona: q.zona, x: j.x, y: j.y } : { zona: cidade.id, ...cidade.inicio };
    const p: Progresso = {
      ...lugar, vida: j.vivo ? Math.ceil(j.vida) : null, ouro: q.ouro, nivel: q.nivel, xp: q.xp, atributos: { ...q.atributos },
      pontosAtributo: q.pontosAtributo, pontosHabilidade: q.pontosHabilidade,
      dados: JSON.stringify({ inventario: q.inventario, equipados: q.equipados, passivas: q.passivas, missoes: q.missoes, kit: q.kit }),
    };
    const serial = JSON.stringify(p);
    if (this.salvos.get(j.id) === serial) return;
    this.salvos.set(j.id, serial);
    this.pendentes.set(j.id, p);
  }

  private async descarregar(): Promise<void> {
    // Personagens e lançamentos são fotografados juntos, sem await no meio.
    for (const j of this.jogadores.values()) this.coletar(j);
    if (!this.pendentes.size && !this.lancamentos.length) return;
    const lote = this.pendentes;
    const lancamentos = this.lancamentos;
    this.pendentes = new Map();
    this.lancamentos = [];
    this.gravando = new Set(lote.keys());
    try {
      await this.escrever([...lote].map(([id, p]) => ({ id, p })), lancamentos);
    } catch (e) {
      console.error('Falha ao gravar; nova tentativa no próximo ciclo:', e);
      // Devolve o lote à fila, sem passar por cima do que já ficou mais novo.
      this.lancamentos = [...lancamentos, ...this.lancamentos];
      this.pendentes = new Map([...lote, ...this.pendentes]);
    } finally {
      this.gravando = new Set();
    }
  }
}
