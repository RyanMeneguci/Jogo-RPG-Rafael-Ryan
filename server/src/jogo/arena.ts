import {
  CURA_REGENERACAO, PERDA_OURO_MORTE, RAIO_VISAO,
  acharCaminho, barraTiro, calcularDano, fatorTipo, danoContinuo, ehBenefico, fatorDefesa, posicaoLivre, tiroLivre, DANO_CONTINUO,
  type Atualizacao, type Evento, type MensagemServidor, type Ninho, type Ponto, type Portal, type Status,
  type TipoDano, type Zona,
} from '@jogo/shared';
import { Criatura, Jogador, type Combatente } from './entidades';
import { usarHabilidade } from './habilidades';
import { desgastar } from './inventario';
import { pensar } from './ia';

export type Efeito = { status: Status; duracao: number };

/** Pacote de dano, fixado no momento do golpe. */
export interface Golpe {
  fonte: Combatente;
  poder: number;
  dano: number;
  tipo: TipoDano;
  efeitos: Efeito[];
  /** Dano gerado por um poder lendário: não dispara outros. */
  secundario?: boolean;
}

interface Projetil {
  pid: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  velocidade: number;
  resta: number;
  perfura: boolean;
  explosao: number;
  golpe: Golpe;
  atingidos: Set<Combatente>;
}

/** Impacto atrasado, área persistente ou armadilha. */
interface Area {
  x: number;
  y: number;
  raio: number;
  golpe: Golpe;
  proximo: number;
  ate: number;
  armadilha: boolean;
}

const TEMPO_CADAVER = 12;
const TEMPO_RENASCER_BANDO = 25;
const FORA_DE_COMBATE = 5;

/** Uma zona viva: jogadores, criaturas e tudo o que acontece entre eles. */
export class Arena {
  readonly jogadores = new Set<Jogador>();
  readonly criaturas = new Set<Criatura>();
  readonly cadaveres: { id: string; x: number; y: number; ate: number }[] = [];
  /** Travessias pedidas neste tick; quem processa é o Mundo. */
  readonly viagens: { jogador: Jogador; portal: Portal }[] = [];
  /** Mortes deste tick; o Mundo distribui as recompensas. */
  readonly abates: { criatura: Criatura; autor: Jogador }[] = [];
  /** Instante em que o último jogador saiu. */
  vaziaDesde = 0;
  /** Só em masmorras: nível e quem já entrou. */
  nivel = 0;
  readonly donos: string[] = [];
  private projeteis: Projetil[] = [];
  private areas: Area[] = [];
  private eventos: { ev: Evento; x: number; y: number }[] = [];
  private renascimentos: { ninho: Ninho; em: number }[] = [];
  private tickAtual = 0;
  private pid = 0;

  constructor(
    readonly zona: Zona,
    readonly relogio: { agora: number },
    private readonly fatorVida = 1,
  ) {
    for (const ninho of zona.ninhos) this.povoar(ninho);
  }

  temChefe(): boolean {
    return [...this.criaturas].some((c) => c.tipo.chefe);
  }

  get agora() {
    return this.relogio.agora;
  }

  // ---------- Entrada e saída ----------

  adicionar(j: Jogador): void {
    j.visiveis.clear();
    if (j.chao.length) j.chaoMudou = true;
    j.chao = [];
    j.caminho = [];
    j.intencao = null;
    j.proximaViagem = this.agora + 1.5;
    this.jogadores.add(j);
  }

  remover(j: Jogador): void {
    this.jogadores.delete(j);
    j.status.clear();
    for (const c of this.criaturas) if (c.dono === j) this.criaturas.delete(c);
    this.areas = this.areas.filter((a) => a.golpe.fonte !== j);
    if (this.jogadores.size === 0) {
      this.vaziaDesde = this.agora;
      // Sem ninguém olhando a zona para; os inimigos voltam ao estado inicial.
      this.projeteis = [];
      this.areas = [];
      this.eventos = [];
      for (const c of this.criaturas) {
        if (c.capangaDe) {
          this.criaturas.delete(c);
          continue;
        }
        c.alvo = null;
        c.caminho = [];
        c.status.clear();
        c.vida = c.vidaMax;
        c.x = c.casa.x;
        c.y = c.casa.y;
      }
    }
  }

  // ---------- Simulação ----------

  tick(dt: number): void {
    if (this.jogadores.size === 0) return;
    this.tickAtual++;
    for (const j of this.jogadores) this.atualizarJogador(j, dt);
    for (const c of this.criaturas) {
      if (c.dono && this.agora >= c.expira) {
        this.criaturas.delete(c);
        continue;
      }
      if (!c.incapaz) {
        pensar(this, c);
        this.andar(c, dt);
      }
    }
    this.separar();
    this.moverProjeteis(dt);
    this.atualizarAreas();
    for (const c of this.todos()) this.atualizarStatus(c, dt);
    this.limpar();
  }

  *todos(): Iterable<Combatente> {
    yield* this.jogadores;
    yield* this.criaturas;
  }

  inimigosDe(c: Combatente): Combatente[] {
    const lista: Combatente[] = [];
    for (const o of this.todos()) if (o.equipe !== c.equipe && o.vivo) lista.push(o);
    return lista;
  }

  private atualizarJogador(j: Jogador, dt: number): void {
    if (!j.vivo) return;
    const emCombate = this.agora < j.combateAte;
    const r = j.classe.recurso.porSegundo;
    // Recursos que esfriam só diminuem fora de combate.
    if (r > 0 || !emCombate) j.ganharRecurso(r * dt);
    if (!emCombate) j.vida = Math.min(j.vidaMax, j.vida + j.vidaMax * (this.zona.segura ? 0.1 : 0.03) * dt);
    if (j.incapaz) return;

    if (j.intencao) this.perseguir(j);
    this.andar(j, dt);

    if (this.agora >= j.proximaViagem) {
      const portal = this.zona.portais.find((p) => j.distancia(p) < 0.8);
      if (portal) {
        j.proximaViagem = Infinity;
        this.viagens.push({ jogador: j, portal });
      }
    }
  }

  /** Aproxima o jogador do alvo e executa a intenção ao chegar no alcance. */
  private perseguir(j: Jogador): void {
    const intencao = j.intencao!;
    const { alvo } = intencao;
    if (!alvo.vivo || !this.criaturas.has(alvo)) {
      j.intencao = null;
      return;
    }
    if (intencao.t === 'habilidade') {
      // usarHabilidade decide de novo se já dá para usar.
      j.intencao = null;
      usarHabilidade(this, j, intencao.i, alvo, alvo);
      if (!j.intencao) return;
    } else if (this.noAlcance(j, alvo, j.ataque.alcance)) {
      j.caminho = [];
      if (this.agora >= j.proximoAtaque) this.ataqueBasico(j, alvo);
      return;
    }
    this.seguir(j, alvo);
  }

  noAlcance(c: Combatente, alvo: Combatente, alcance: number): boolean {
    return c.distancia(alvo) <= alcance && tiroLivre(this.zona, c, alvo);
  }

  /** Recalcula o caminho até o alvo de tempos em tempos. */
  seguir(c: Combatente, destino: Ponto): void {
    if (this.agora < c.proximoCaminho) return;
    c.proximoCaminho = this.agora + 0.3 + Math.random() * 0.2;
    c.caminho = acharCaminho(this.zona, c, destino, 800);
  }

  ataqueBasico(c: Combatente, alvo: Combatente): void {
    c.proximoAtaque = this.agora + c.ataque.intervalo * (c.tem('lobo') ? 0.7 : 1);
    const efeitos: Efeito[] = [];
    if (c instanceof Criatura) {
      const e = c.tipo.efeito;
      if (e && Math.random() < e.chance) efeitos.push(e);
      efeitos.push(...c.efeitosInvocacao);
    }
    const golpe: Golpe = { fonte: c, poder: this.poderDaAcao(c), dano: c.ataque.dano, tipo: c.ataque.tipo, efeitos };
    if (c.ataque.alcance > 2) this.atirar(golpe, c, alvo, { velocidade: 12, alcance: c.ataque.alcance + 1.5 });
    else {
      this.evento({ e: 'golpe', id: c.id, alvo: alvo.id, tipo: golpe.tipo }, c);
      this.ferir(golpe, alvo);
    }
    if (c instanceof Jogador) c.ganharRecurso(c.classe.recurso.porAtaqueBasico);
  }

  /** Poder da ação; atacar furtivo dobra o dano e revela. */
  poderDaAcao(c: Combatente): number {
    const poder = c.poder() * (c.tem('furtivo') ? 2 : 1);
    c.status.delete('furtivo');
    return poder;
  }

  // ---------- Dano, cura e status ----------

  ferir(g: Golpe, alvo: Combatente): void {
    if (!alvo.vivo) return;
    this.provocar(alvo, g.fonte);
    if (alvo.tem('invulneravel')) return this.evento({ e: 'texto', id: alvo.id, v: 'imune' }, alvo);
    const f = g.fonte instanceof Jogador ? g.fonte.ficha : null;
    if (g.dano > 0) {
      const ceifa = f?.poderes.has('ceifa') && alvo.vida < alvo.vidaMax * 0.3 ? 1.5 : 1;
      const r = calcularDano({
        poder: g.poder, multiplicador: g.dano * ceifa * (f ? fatorTipo(f, g.tipo) : 1), danoCritico: g.fonte.danoCritico, tipo: g.tipo, critico: g.fonte.critico,
        esquiva: alvo.esquiva, bloqueio: alvo.bloqueio, resistencias: alvo.resistencias, defesa: fatorDefesa(alvo.tem),
      });
      if (r.esquivou) return this.evento({ e: 'texto', id: alvo.id, v: 'esquiva' }, alvo);
      if (r.bloqueou) this.evento({ e: 'texto', id: alvo.id, v: 'bloqueio' }, alvo);
      this.tirarVida(alvo, r.valor, g.tipo, g.fonte, r.critico);
      if (alvo instanceof Jogador && alvo.vivo) this.aposSofrer(alvo, g.fonte, r.valor);
      if (f) this.aposFerir(g, g.fonte as Jogador, alvo, r);
    }
    if (!alvo.vivo) return;
    for (const e of g.efeitos) this.aplicar(alvo, e, g.fonte, g.poder);
    if (g.dano > 0 && g.fonte.tem('imbuido')) this.aplicar(alvo, { status: 'veneno', duracao: 4 }, g.fonte, g.poder);
  }

  /** Reações de quem apanhou: recurso, desgaste e espinhos. */
  private aposSofrer(j: Jogador, fonte: Combatente, valor: number): void {
    j.ganharRecurso(j.classe.recurso.aoReceberDano);
    const pecas = Object.values(j.personagem.equipados);
    if (pecas.length && Math.random() < 0.04) desgastar(j, [pecas[Math.floor(Math.random() * pecas.length)]!], 0);
    if (j.ficha.poderes.has('espinhos') && fonte.vivo && fonte !== j) {
      this.tirarVida(fonte, Math.max(1, Math.round(valor * 0.3)), 'fisico', j, false);
    }
  }

  /** Roubo de vida e poderes lendários de quem bateu. */
  private aposFerir(g: Golpe, j: Jogador, alvo: Combatente, r: { valor: number; critico: boolean }): void {
    if (g.secundario || !j.vivo) return;
    const roubo = Math.min(j.ficha.bonus.roubo, 10) / 100;
    if (roubo) j.vida = Math.min(j.vidaMax, j.vida + Math.min(r.valor * roubo, j.vidaMax * 0.05));
    if (r.critico && alvo.vivo && j.ficha.poderes.has('geada')) this.aplicar(alvo, { status: 'congelamento', duracao: 1 }, j, 0);
    if (j.ficha.poderes.has('brasa') && Math.random() < 0.15) {
      this.explodir({ ...g, dano: 0.6, tipo: 'fogo', efeitos: [], secundario: true }, alvo, 1.6);
    }
  }

  aplicar(alvo: Combatente, { status, duracao }: Efeito, fonte: Combatente, poder: number): void {
    // Urso e lobo não coexistem.
    if (status === 'urso') alvo.status.delete('lobo');
    if (status === 'lobo') alvo.status.delete('urso');
    const atual = alvo.status.get(status);
    alvo.status.set(status, {
      inicio: atual?.inicio ?? this.agora,
      ate: Math.max(atual?.ate ?? 0, this.agora + duracao),
      poder: Math.max(atual?.poder ?? 0, poder),
      fonte,
    });
    if (status === 'congelamento' || status === 'atordoamento') alvo.caminho = [];
  }

  curar(c: Combatente, valor: number): void {
    if (!c.vivo) return;
    const antes = c.vida;
    if (c instanceof Jogador) valor *= 1 + c.ficha.bonus.cura / 100;
    c.vida = Math.min(c.vidaMax, c.vida + valor);
    if (c.vida - antes >= 1) this.evento({ e: 'cura', id: c.id, v: Math.round(c.vida - antes) }, c);
  }

  private tirarVida(alvo: Combatente, valor: number, tipo: TipoDano, fonte: Combatente, critico: boolean): void {
    alvo.vida = Math.max(0, alvo.vida - valor);
    this.evento({ e: 'dano', id: alvo.id, de: this.autor(fonte).id, v: valor, critico, tipo }, alvo);
    if (alvo.vida <= 0) this.morrer(alvo, fonte);
  }

  /** Marca os dois lados em combate e faz o inimigo reagir. */
  private provocar(alvo: Combatente, fonte: Combatente): void {
    alvo.combateAte = this.agora + FORA_DE_COMBATE;
    this.autor(fonte).combateAte = this.agora + FORA_DE_COMBATE;
    if (alvo instanceof Criatura && !alvo.dono && !alvo.alvo && fonte.vivo) {
      alvo.alvo = fonte;
      // O bando inteiro reage junto.
      for (const c of this.criaturas) if (!c.dono && !c.alvo && c.distancia(alvo) < 5) c.alvo = fonte;
    }
  }

  /** Invocações lutam em nome do dono. */
  private autor(c: Combatente): Combatente {
    return c instanceof Criatura && c.dono ? c.dono : c;
  }

  private morrer(alvo: Combatente, fonte: Combatente): void {
    alvo.status.clear();
    alvo.caminho = [];
    this.evento({ e: 'morte', id: alvo.id, x: alvo.x, y: alvo.y }, alvo);
    if (alvo instanceof Jogador) {
      const { personagem } = alvo;
      const ouroPerdido = Math.floor(personagem.ouro * PERDA_OURO_MORTE);
      personagem.ouro -= ouroPerdido;
      desgastar(alvo, Object.values(personagem.equipados), 0.1);
      alvo.intencao = null;
      alvo.conexao.enviar({ t: 'morreu', por: fonte.nome, ouroPerdido });
      return;
    }
    const c = alvo as Criatura;
    this.criaturas.delete(c);
    if (c.dono) return;
    this.cadaveres.push({ id: c.id, x: c.x, y: c.y, ate: this.agora + TEMPO_CADAVER });
    const autor = this.autor(fonte);
    if (autor instanceof Jogador) {
      if (!c.capangaDe) this.abates.push({ criatura: c, autor });
      if (autor.ficha.poderes.has('sede')) this.curar(autor, autor.vidaMax * 0.05);
    }
    // Sem o chefe, os capangas se desfazem.
    if (c.tipo.chefe) for (const o of this.criaturas) if (o.capangaDe === c) this.criaturas.delete(o);
    for (const j of this.jogadores) {
      // Necromante e Bruxo se alimentam de qualquer morte próxima.
      const colhe = (j.classe.id === 'necromante' || j.classe.id === 'bruxo') && j.vivo && j.distancia(c) < 10;
      if (j === autor || colhe) j.ganharRecurso(j.classe.recurso.porAbate);
    }
    const { ninho } = c;
    if (ninho && ninho.renascer !== Infinity && ![...this.criaturas].some((o) => o.ninho === ninho)) {
      this.renascimentos.push({ ninho, em: this.agora + (ninho.renascer ?? TEMPO_RENASCER_BANDO) });
    }
  }

  private atualizarStatus(c: Combatente, dt: number): void {
    for (const [status, e] of c.status) {
      if (this.agora >= e.ate) {
        c.status.delete(status);
        continue;
      }
      // Efeitos por segundo são aplicados quando o relógio cruza um segundo inteiro do efeito.
      const segundos = this.agora - e.inicio;
      if (Math.floor(segundos) === Math.floor(segundos - dt)) continue;
      if (status === 'regeneracao') this.curar(c, c.vidaMax * CURA_REGENERACAO);
      const d = DANO_CONTINUO[status];
      if (d && !c.tem('invulneravel')) {
        const resistencia = Math.min(c.resistencias[d.tipo] ?? 0, 0.75);
        const valor = danoContinuo(status, e.poder, segundos) * (1 - resistencia) * fatorDefesa(c.tem)
          * (e.fonte instanceof Jogador ? 1 + e.fonte.ficha.bonus.continuo / 100 : 1);
        c.combateAte = this.agora + FORA_DE_COMBATE;
        this.tirarVida(c, Math.max(1, Math.round(valor)), d.tipo, e.fonte, false);
        if (!c.vivo) return;
      }
    }
  }

  // ---------- Projéteis e áreas ----------

  atirar(
    golpe: Golpe, de: Ponto, para: Ponto,
    o: { velocidade: number; alcance: number; perfura?: boolean; explosao?: number },
  ): void {
    const d = Math.hypot(para.x - de.x, para.y - de.y) || 1;
    const p: Projetil = {
      pid: ++this.pid, x: de.x, y: de.y, dx: (para.x - de.x) / d, dy: (para.y - de.y) / d,
      velocidade: o.velocidade, resta: o.alcance, perfura: o.perfura ?? false, explosao: o.explosao ?? 0,
      golpe, atingidos: new Set(),
    };
    this.projeteis.push(p);
    this.evento(
      { e: 'projetil', pid: p.pid, x: p.x, y: p.y, dx: p.dx, dy: p.dy, vel: p.velocidade, alcance: o.alcance, tipo: golpe.tipo },
      de,
    );
  }

  private moverProjeteis(dt: number): void {
    this.projeteis = this.projeteis.filter((p) => {
      const passo = Math.min(p.velocidade * dt, p.resta);
      const alvos = this.inimigosDe(p.golpe.fonte);
      // Subpassos curtos para não atravessar alvos nem paredes finas.
      const n = Math.ceil(passo / 0.25);
      for (let k = 0; k < n; k++) {
        p.x += (p.dx * passo) / n;
        p.y += (p.dy * passo) / n;
        if (barraTiro(this.zona, Math.round(p.x), Math.round(p.y))) return this.encerrarProjetil(p);
        for (const alvo of alvos) {
          if (!alvo.vivo || p.atingidos.has(alvo) || alvo.distancia(p) > 0.55) continue;
          p.atingidos.add(alvo);
          if (p.explosao) return this.encerrarProjetil(p);
          this.ferir(p.golpe, alvo);
          if (!p.perfura) return this.encerrarProjetil(p);
        }
      }
      p.resta -= passo;
      return p.resta > 0.001 || this.encerrarProjetil(p);
    });
  }

  private encerrarProjetil(p: Projetil): false {
    this.evento({ e: 'fim', pid: p.pid }, p);
    if (p.explosao) this.explodir(p.golpe, p, p.explosao);
    return false;
  }

  /** Atinge todos os inimigos no círculo. */
  explodir(golpe: Golpe, centro: Ponto, raio: number): void {
    this.evento({ e: 'area', x: centro.x, y: centro.y, raio, tipo: golpe.tipo, dur: 0.35, aviso: false }, centro);
    for (const alvo of this.inimigosDe(golpe.fonte)) if (alvo.distancia(centro) <= raio + 0.3) this.ferir(golpe, alvo);
  }

  criarArea(golpe: Golpe, centro: Ponto, raio: number, atraso: number, duracao: number, armadilha = false): void {
    const { x, y } = centro;
    const ate = this.agora + (duracao || atraso);
    this.areas.push({ x, y, raio, golpe, proximo: this.agora + atraso, ate, armadilha });
    this.evento({ e: 'area', x, y, raio, tipo: golpe.tipo, dur: duracao || atraso, aviso: !duracao || armadilha }, centro);
  }

  private atualizarAreas(): void {
    this.areas = this.areas.filter((a) => {
      if (a.armadilha) {
        // Gatilho maior que o alcance corpo a corpo: quem ataca o dono em cima dela também dispara.
        if (this.agora >= a.proximo && this.inimigosDe(a.golpe.fonte).some((c) => c.distancia(a) <= 1.4)) {
          this.explodir(a.golpe, a, a.raio);
          return false;
        }
        return this.agora < a.ate;
      }
      if (this.agora < a.proximo) return true;
      this.explodir(a.golpe, a, a.raio);
      a.proximo += 1;
      return a.proximo < a.ate;
    });
  }

  // ---------- Movimento ----------

  private andar(c: Combatente, dt: number): void {
    let resta = c.velocidade() * dt;
    while (resta > 0 && c.caminho.length) {
      const alvo = c.caminho[0]!;
      const d = c.distancia(alvo);
      if (d <= resta) {
        c.x = alvo.x;
        c.y = alvo.y;
        c.caminho.shift();
        resta -= d;
      } else {
        c.x += ((alvo.x - c.x) / d) * resta;
        c.y += ((alvo.y - c.y) / d) * resta;
        resta = 0;
      }
    }
  }

  /** Desloca em linha reta até onde houver espaço. Usado por saltos, teleportes e puxões. */
  deslocar(c: Combatente, para: Ponto, alcance: number): void {
    const d = c.distancia(para);
    const total = Math.min(d, alcance);
    const passos = Math.ceil(total / 0.1);
    const de = { x: c.x, y: c.y };
    for (let k = 1; k <= passos; k++) {
      const f = ((k / passos) * total) / d;
      const x = de.x + (para.x - de.x) * f;
      const y = de.y + (para.y - de.y) * f;
      if (!posicaoLivre(this.zona, x, y)) break;
      c.x = x;
      c.y = y;
    }
    c.caminho = [];
  }

  /** Evita que criaturas fiquem empilhadas. */
  private separar(): void {
    const lista = [...this.criaturas];
    for (let a = 0; a < lista.length; a++)
      for (let b = a + 1; b < lista.length; b++) {
        const p = lista[a]!;
        const q = lista[b]!;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d >= 0.7) continue;
        const ux = d ? dx / d : 1;
        const uy = d ? dy / d : 0;
        const empurrao = (0.7 - d) * 0.25;
        for (const [c, s] of [[p, -1], [q, 1]] as const) {
          const x = c.x + ux * empurrao * s;
          const y = c.y + uy * empurrao * s;
          if (posicaoLivre(this.zona, x, y)) {
            c.x = x;
            c.y = y;
          }
        }
      }
  }

  // ---------- Bandos ----------

  private povoar(ninho: Ninho): void {
    for (const especie of ninho.bando) {
      const c = new Criatura(especie, ninho.nivel, this.pontoLivrePerto(ninho, 2), null, { elite: ninho.elite, fatorVida: this.fatorVida });
      c.ninho = ninho;
      this.criaturas.add(c);
    }
  }

  pontoLivrePerto(centro: Ponto, raio: number): Ponto {
    for (let k = 0; k < 20; k++) {
      const x = centro.x + (Math.random() * 2 - 1) * raio;
      const y = centro.y + (Math.random() * 2 - 1) * raio;
      if (posicaoLivre(this.zona, x, y)) return { x, y };
    }
    return { x: centro.x, y: centro.y };
  }

  private limpar(): void {
    while (this.cadaveres[0] && this.cadaveres[0].ate <= this.agora) this.cadaveres.shift();
    this.renascimentos = this.renascimentos.filter(({ ninho, em }) => {
      // Não faz o bando surgir em cima de alguém.
      if (this.agora < em || [...this.jogadores].some((j) => j.distancia(ninho) < 9)) return true;
      this.povoar(ninho);
      return false;
    });
  }

  // ---------- Rede ----------

  /** Faz os vizinhos receberem os dados completos de novo (nível ou vida máxima mudou). */
  reanunciar(c: Combatente): void {
    for (const j of this.jogadores) j.visiveis.delete(c.id);
  }

  evento(ev: Evento, p: Ponto): void {
    this.eventos.push({ ev, x: p.x, y: p.y });
  }

  /** Entidades no campo de visão; marca-as como conhecidas. */
  visao(j: Jogador) {
    const vistos = [...this.todos()].filter((c) => c === j || c.distancia(j) <= RAIO_VISAO);
    j.visiveis.clear();
    for (const c of vistos) j.visiveis.add(c.id);
    return vistos.map((c) => c.publico());
  }

  /** Envia a cada jogador só o que mudou perto dele. */
  transmitir(): void {
    if (this.jogadores.size === 0) return;
    const tempo = Date.now();
    const atualizacoes = new Map<Combatente, Atualizacao>();
    for (const c of this.todos()) {
      const a: Atualizacao = [
        c.id, Math.round(c.x * 100) / 100, Math.round(c.y * 100) / 100, c.caminho.length ? 1 : 0,
        Math.ceil(c.vida), [...c.status.keys()],
      ];
      const serial = JSON.stringify(a);
      if (serial !== c.serial) {
        c.serial = serial;
        c.tickMudou = this.tickAtual;
      }
      atualizacoes.set(c, a);
    }
    for (const j of this.jogadores) {
      const m: Extract<MensagemServidor, { t: 'estado' }> = { t: 'estado', tempo };
      const agora = new Set<string>();
      for (const [c, a] of atualizacoes) {
        if (c !== j && c.distancia(j) > RAIO_VISAO) continue;
        agora.add(c.id);
        if (!j.visiveis.has(c.id)) (m.novas ??= []).push(c.publico());
        // Um tick extra depois da mudança garante que a interpolação chegue ao ponto final.
        else if (this.tickAtual - c.tickMudou <= 1) (m.e ??= []).push(a);
      }
      const saiu = [...j.visiveis].filter((id) => !agora.has(id));
      if (saiu.length) m.saiu = saiu;
      j.visiveis.clear();
      for (const id of agora) j.visiveis.add(id);
      const ev = this.eventos.filter((e) => j.distancia(e) <= RAIO_VISAO).map((e) => e.ev);
      if (ev.length) m.ev = ev;
      const recurso = Math.floor(j.recurso);
      if (recurso !== j.recursoEnviado) m.recurso = j.recursoEnviado = recurso;
      if (Object.keys(m).length > 2) j.conexao.enviar(m);
    }
    this.eventos = [];
  }

  /** Separa os efeitos de uma habilidade entre quem usa e quem sofre. */
  static separarEfeitos(efeitos: Efeito[]) {
    return {
      bons: efeitos.filter((e) => ehBenefico(e.status)),
      maus: efeitos.filter((e) => !ehBenefico(e.status)),
    };
  }
}
