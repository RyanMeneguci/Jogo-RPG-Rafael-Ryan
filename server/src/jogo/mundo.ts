import {
  ZONAS, acharCaminho, posicaoLivre, velocidadeMovimento,
  type JogadorPublico, type MensagemServidor, type Personagem, type Ponto, type Zona,
} from '@jogo/shared';

/** Canal de saída de um jogador (o WebSocket, ou um dublê nos testes). */
export interface Conexao {
  enviar(mensagem: MensagemServidor): void;
  encerrar(): void;
}

export interface Jogador {
  contaId: string;
  personagem: Personagem;
  conexao: Conexao;
  zona: Zona;
  caminho: Ponto[];
  /** Posição mudou desde o último salvamento? */
  alterado: boolean;
}

export type Salvar = (id: string, zona: string, x: number, y: number) => Promise<void>;

/** Estado autoritativo do mundo. Não conhece rede nem banco diretamente. */
export class Mundo {
  private jogadores = new Map<string, Jogador>();

  constructor(private readonly salvar: Salvar) {}

  estaOnline(personagemId: string): boolean {
    return this.jogadores.has(personagemId);
  }

  get total(): number {
    return this.jogadores.size;
  }

  /** Derruba a conexão anterior da conta, salvando a posição antes. */
  async desconectarConta(contaId: string): Promise<void> {
    for (const j of this.jogadores.values()) {
      if (j.contaId !== contaId) continue;
      j.conexao.enviar({ t: 'erro', codigo: 'substituido', msg: 'Sua conta entrou em outro lugar' });
      j.conexao.encerrar();
      await this.remover(j);
    }
  }

  entrar(contaId: string, personagem: Personagem, conexao: Conexao): Jogador {
    const zona = ZONAS[personagem.zona] ?? ZONAS['cidade']!;
    // Posição salva inválida (mapa mudou) volta ao ponto inicial.
    if (zona.id !== personagem.zona || !posicaoLivre(zona, personagem.x, personagem.y)) {
      Object.assign(personagem, { zona: zona.id, x: zona.inicio.x, y: zona.inicio.y });
    }
    const jogador: Jogador = { contaId, personagem, conexao, zona, caminho: [], alterado: false };
    const vizinhos = this.daZona(zona.id);
    this.jogadores.set(personagem.id, jogador);
    conexao.enviar({
      t: 'bemvindo',
      tempo: Date.now(),
      personagem,
      jogadores: vizinhos.map((v) => this.publico(v)),
    });
    for (const v of vizinhos) v.conexao.enviar({ t: 'entrou', jogador: this.publico(jogador) });
    return jogador;
  }

  async remover(jogador: Jogador): Promise<void> {
    const { id } = jogador.personagem;
    // Uma conexão antiga não pode remover a sessão nova do mesmo personagem.
    if (this.jogadores.get(id) !== jogador) return;
    this.jogadores.delete(id);
    for (const v of this.daZona(jogador.zona.id)) v.conexao.enviar({ t: 'saiu', id });
    await this.persistir(jogador);
  }

  mover(jogador: Jogador, x: number, y: number): void {
    const { zona, personagem } = jogador;
    // Limita o destino ao mapa e a uma distância máxima, o que também limita o custo do A*.
    const limitar = (v: number, centro: number, max: number) =>
      Math.min(Math.max(v, centro - 24, 0), centro + 24, max);
    const destino = {
      x: limitar(x, personagem.x, zona.largura - 1),
      y: limitar(y, personagem.y, zona.altura - 1),
    };
    jogador.caminho = acharCaminho(zona, personagem, destino);
  }

  parar(jogador: Jogador): void {
    jogador.caminho = [];
  }

  /** Avança a simulação em `dt` segundos e envia o estado de cada zona. */
  tick(dt: number): void {
    const porZona = new Map<string, Jogador[]>();
    for (const j of this.jogadores.values()) {
      this.andar(j, dt);
      const lista = porZona.get(j.zona.id);
      if (lista) lista.push(j);
      else porZona.set(j.zona.id, [j]);
    }
    const tempo = Date.now();
    for (const lista of porZona.values()) {
      const mensagem: MensagemServidor = {
        t: 'estado',
        tempo,
        jogadores: lista.map((j) => [
          j.personagem.id,
          Math.round(j.personagem.x * 1000) / 1000,
          Math.round(j.personagem.y * 1000) / 1000,
          j.caminho.length ? 1 : 0,
        ]),
      };
      for (const j of lista) j.conexao.enviar(mensagem);
    }
  }

  async salvarTodos(): Promise<void> {
    await Promise.all([...this.jogadores.values()].filter((j) => j.alterado).map((j) => this.persistir(j)));
  }

  private andar(j: Jogador, dt: number): void {
    let resta = velocidadeMovimento(j.personagem.atributos) * dt;
    while (resta > 0 && j.caminho.length) {
      const alvo = j.caminho[0]!;
      const p = j.personagem;
      const d = Math.hypot(alvo.x - p.x, alvo.y - p.y);
      if (d <= resta) {
        p.x = alvo.x;
        p.y = alvo.y;
        j.caminho.shift();
        resta -= d;
      } else {
        p.x += ((alvo.x - p.x) / d) * resta;
        p.y += ((alvo.y - p.y) / d) * resta;
        resta = 0;
      }
      j.alterado = true;
    }
  }

  private async persistir(j: Jogador): Promise<void> {
    j.alterado = false;
    const { id, x, y } = j.personagem;
    try {
      await this.salvar(id, j.zona.id, x, y);
    } catch (e) {
      j.alterado = true;
      console.error('Falha ao salvar', id, e);
    }
  }

  private daZona(zonaId: string): Jogador[] {
    return [...this.jogadores.values()].filter((j) => j.zona.id === zonaId);
  }

  private publico({ personagem: p }: Jogador): JogadorPublico {
    return { id: p.id, nome: p.nome, classe: p.classe, nivel: p.nivel, x: p.x, y: p.y };
  }
}
