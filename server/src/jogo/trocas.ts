import type { Item } from '@jogo/shared';
import type { Jogador } from './entidades';
import { espacosLivres } from './inventario';

interface Lado {
  j: Jogador;
  itens: Item[];
  ouro: number;
  pronto: boolean;
}
export type Troca = [Lado, Lado];

const ALCANCE = 8;

/** Comércio direto. A entrega acontece de uma vez, depois que os dois confirmam a mesma oferta. */
export class Trocas {
  private pedidos = new Map<Jogador, { de: Jogador; ate: number }>();
  private ativas = new Set<Troca>();

  constructor(
    private readonly relogio: { agora: number },
    private readonly buscar: (nome: string) => Jogador | undefined,
    private readonly aoConcluir: () => void,
  ) {}

  comando(j: Jogador, acao: 'pedir' | 'aceitar' | 'recusar' | 'confirmar' | 'cancelar', nome: string): void {
    switch (acao) {
      case 'pedir': {
        const alvo = this.buscar(nome);
        if (!alvo || alvo === j) return j.avisar('Jogador não encontrado');
        if (!this.perto(j, alvo)) return j.avisar('Cheguem mais perto um do outro');
        if (j.troca || alvo.troca) return j.avisar('Já existe uma troca em andamento');
        const atual = this.pedidos.get(alvo);
        if (atual && atual.ate > this.relogio.agora) return j.avisar(`${alvo.nome} já tem um pedido pendente`);
        this.pedidos.set(alvo, { de: j, ate: this.relogio.agora + 30 });
        alvo.conexao.enviar({ t: 'convite', tipo: 'troca', de: j.nome });
        return j.avisar(`Pedido de troca enviado a ${alvo.nome}`);
      }
      case 'aceitar': {
        const p = this.pedidos.get(j);
        this.pedidos.delete(j);
        if (!p || p.ate < this.relogio.agora || this.buscar(p.de.nome) !== p.de) return j.avisar('O pedido expirou');
        if (j.troca || p.de.troca) return j.avisar('Já existe uma troca em andamento');
        if (!this.perto(j, p.de)) return j.avisar('Cheguem mais perto um do outro');
        const troca: Troca = [{ j: p.de, itens: [], ouro: 0, pronto: false }, { j, itens: [], ouro: 0, pronto: false }];
        this.ativas.add(troca);
        for (const l of troca) l.j.troca = troca;
        return this.enviar(troca);
      }
      case 'recusar': {
        const p = this.pedidos.get(j);
        this.pedidos.delete(j);
        p?.de.avisar(`${j.nome} recusou a troca`);
        return;
      }
      case 'cancelar':
        return this.encerrar(j, 'Troca cancelada');
      case 'confirmar': {
        const t = j.troca;
        if (!t) return;
        t.find((l) => l.j === j)!.pronto = true;
        if (t.every((l) => l.pronto)) this.concluir(t);
        else this.enviar(t);
      }
    }
  }

  ofertar(j: Jogador, posicoes: number[], ouro: number): void {
    const t = j.troca;
    if (!t) return;
    if (ouro > j.personagem.ouro) return j.avisar('Ouro insuficiente');
    const lado = t.find((l) => l.j === j)!;
    lado.itens = [...new Set(posicoes)].flatMap((i) => j.personagem.inventario[i] ?? []);
    lado.ouro = ouro;
    // Qualquer mudança exige nova confirmação dos dois.
    for (const l of t) l.pronto = false;
    this.enviar(t);
  }

  /** Cancela a troca em que o jogador estiver. */
  encerrar(j: Jogador, motivo: string): void {
    this.pedidos.delete(j);
    if (j.troca) this.fechar(j.troca, motivo);
  }

  /** Chamado de tempos em tempos: quem se afasta encerra a troca. */
  vigiar(): void {
    for (const t of this.ativas) if (!this.perto(t[0].j, t[1].j)) this.fechar(t, 'Troca cancelada: vocês se afastaram');
  }

  private concluir(t: Troca): void {
    for (const [a, b] of [[t[0], t[1]], [t[1], t[0]]] as const) {
      const inv = a.j.personagem.inventario;
      if (a.ouro > a.j.personagem.ouro || a.itens.some((i) => !inv.includes(i))) return this.fechar(t, 'Troca cancelada: a oferta mudou');
      if (espacosLivres(a.j) + a.itens.length < b.itens.length) return this.fechar(t, `Troca cancelada: ${a.j.nome} não tem espaço`);
    }
    for (const l of t) {
      const { inventario } = l.j.personagem;
      for (const i of l.itens) inventario[inventario.indexOf(i)] = null;
      l.j.personagem.ouro -= l.ouro;
    }
    for (const [a, b] of [[t[0], t[1]], [t[1], t[0]]] as const) {
      const { inventario } = b.j.personagem;
      for (const i of a.itens) inventario[inventario.indexOf(null)] = i;
      b.j.personagem.ouro += a.ouro;
      b.j.fichaMudou = true;
    }
    this.fechar(t, 'Troca concluída');
    this.aoConcluir();
  }

  private fechar(t: Troca, msg: string): void {
    this.ativas.delete(t);
    for (const { j } of t) {
      j.troca = null;
      j.conexao.enviar({ t: 'fimTroca' });
      j.avisar(msg);
    }
  }

  private enviar(t: Troca): void {
    const publico = (l: Lado) => ({ nome: l.j.nome, itens: l.itens, ouro: l.ouro, pronto: l.pronto });
    t[0].j.conexao.enviar({ t: 'troca', meu: publico(t[0]), outro: publico(t[1]) });
    t[1].j.conexao.enviar({ t: 'troca', meu: publico(t[1]), outro: publico(t[0]) });
  }

  private perto(a: Jogador, b: Jogador): boolean {
    return a.vivo && b.vivo && a.personagem.zona === b.personagem.zona && a.distancia(b) <= ALCANCE;
  }
}
