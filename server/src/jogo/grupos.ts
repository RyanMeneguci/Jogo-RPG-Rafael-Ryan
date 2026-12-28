import { TAMANHO_GRUPO } from '@jogo/shared';
import type { Jogador } from './entidades';

export interface Grupo {
  lider: Jogador;
  membros: Jogador[];
}

/** Grupos de até 4 jogadores. Existem só na memória: quem desconecta sai do grupo. */
export class Grupos {
  private convites = new Map<Jogador, { de: Jogador; ate: number }>();

  constructor(
    private readonly relogio: { agora: number },
    private readonly buscar: (nome: string) => Jogador | undefined,
  ) {}

  comando(j: Jogador, acao: 'convidar' | 'aceitar' | 'recusar' | 'sair' | 'expulsar', nome: string): void {
    switch (acao) {
      case 'convidar': {
        const alvo = this.buscar(nome);
        if (!alvo || alvo === j) return j.avisar('Jogador não encontrado');
        if (j.grupo && j.grupo.lider !== j) return j.avisar('Só o líder convida');
        if (alvo.grupo) return j.avisar(`${alvo.nome} já tem grupo`);
        if ((j.grupo?.membros.length ?? 1) >= TAMANHO_GRUPO) return j.avisar('Grupo cheio');
        // Um convite por vez evita que alguém soterre o outro de janelas.
        const atual = this.convites.get(alvo);
        if (atual && atual.ate > this.relogio.agora) return j.avisar(`${alvo.nome} já tem um convite pendente`);
        this.convites.set(alvo, { de: j, ate: this.relogio.agora + 30 });
        alvo.conexao.enviar({ t: 'convite', tipo: 'grupo', de: j.nome });
        return j.avisar(`Convite enviado a ${alvo.nome}`);
      }
      case 'aceitar': {
        const c = this.convites.get(j);
        this.convites.delete(j);
        if (!c || c.ate < this.relogio.agora || this.buscar(c.de.nome) !== c.de) return j.avisar('O convite expirou');
        if (j.grupo) return j.avisar('Você já tem grupo');
        const grupo = (c.de.grupo ??= { lider: c.de, membros: [c.de] });
        if (grupo.membros.length >= TAMANHO_GRUPO) return j.avisar('Grupo cheio');
        grupo.membros.push(j);
        j.grupo = grupo;
        return this.anunciar(grupo, `${j.nome} entrou no grupo.`);
      }
      case 'recusar': {
        const c = this.convites.get(j);
        this.convites.delete(j);
        c?.de.avisar(`${j.nome} recusou o convite`);
        return;
      }
      case 'sair':
        return this.sair(j);
      case 'expulsar': {
        const alvo = this.buscar(nome);
        if (j.grupo?.lider === j && alvo && alvo !== j && alvo.grupo === j.grupo) this.sair(alvo);
      }
    }
  }

  sair(j: Jogador): void {
    this.convites.delete(j);
    const g = j.grupo;
    if (!g) return;
    j.grupo = null;
    g.membros = g.membros.filter((m) => m !== j);
    j.conexao.enviar({ t: 'grupo', membros: [] });
    this.anunciar(g, `${j.nome} saiu do grupo.`);
    if (g.membros.length === 1) {
      const so = g.membros[0]!;
      so.grupo = null;
      so.conexao.enviar({ t: 'grupo', membros: [] });
    } else if (g.lider === j) g.lider = g.membros[0]!;
    if (g.membros.length > 1) this.enviar(g);
  }

  enviar(g: Grupo): void {
    const membros = g.membros.map((m) => ({
      id: m.id, nome: m.nome, classe: m.classe.id, nivel: m.nivel, vida: Math.ceil(m.vida), vidaMax: m.vidaMax,
      zona: m.personagem.zona, lider: m === g.lider,
    }));
    for (const m of g.membros) m.conexao.enviar({ t: 'grupo', membros });
  }

  private anunciar(g: Grupo, msg: string): void {
    for (const m of g.membros) m.conexao.enviar({ t: 'chat', canal: 'sistema', de: '', msg });
    this.enviar(g);
  }
}
