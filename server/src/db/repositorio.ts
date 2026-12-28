import { randomUUID } from 'node:crypto';
import { CLASSES, ZONAS, chaveDeNome, type IdClasse, type Personagem } from '@jogo/shared';
import type { Banco } from './banco';

export interface Conta {
  id: string;
  usuario: string;
  senha_hash: string;
}

/** Linha da tabela → objeto do jogo. BIGINT vem como texto no pg, por isso Number(). */
function paraPersonagem(l: any): Personagem {
  return {
    id: l.id,
    nome: l.nome,
    classe: l.classe,
    nivel: Number(l.nivel),
    xp: Number(l.xp),
    ouro: Number(l.ouro),
    atributos: {
      forca: Number(l.forca),
      destreza: Number(l.destreza),
      inteligencia: Number(l.inteligencia),
      vitalidade: Number(l.vitalidade),
    },
    pontosAtributo: Number(l.pontos_atributo),
    pontosHabilidade: Number(l.pontos_habilidade),
    zona: l.zona,
    x: Number(l.x),
    y: Number(l.y),
  };
}

/** Único lugar com SQL de regras de negócio. */
export class Repositorio {
  constructor(private readonly banco: Banco) {}

  /** Devolve null se o usuário já existe. */
  async criarConta(usuario: string, senhaHash: string): Promise<string | null> {
    const linhas = await this.banco.consultar<{ id: string }>(
      `INSERT INTO contas (id, usuario, usuario_chave, senha_hash, criada_em) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (usuario_chave) DO NOTHING RETURNING id`,
      [randomUUID(), usuario, usuario.toLowerCase(), senhaHash, Date.now()],
    );
    return linhas[0]?.id ?? null;
  }

  async buscarConta(usuario: string): Promise<Conta | null> {
    const linhas = await this.banco.consultar<Conta>(
      'SELECT id, usuario, senha_hash FROM contas WHERE usuario_chave = ?',
      [usuario.toLowerCase()],
    );
    return linhas[0] ?? null;
  }

  async criarSessao(tokenHash: string, contaId: string, expiraEm: number): Promise<void> {
    await this.banco.consultar('DELETE FROM sessoes WHERE expira_em < ?', [Date.now()]);
    await this.banco.consultar('INSERT INTO sessoes (token_hash, conta_id, expira_em) VALUES (?, ?, ?)', [
      tokenHash, contaId, expiraEm,
    ]);
  }

  async contaDaSessao(tokenHash: string): Promise<string | null> {
    const linhas = await this.banco.consultar<{ conta_id: string }>(
      'SELECT conta_id FROM sessoes WHERE token_hash = ? AND expira_em > ?',
      [tokenHash, Date.now()],
    );
    return linhas[0]?.conta_id ?? null;
  }

  async apagarSessao(tokenHash: string): Promise<void> {
    await this.banco.consultar('DELETE FROM sessoes WHERE token_hash = ?', [tokenHash]);
  }

  async listarPersonagens(contaId: string): Promise<Personagem[]> {
    const linhas = await this.banco.consultar(
      'SELECT * FROM personagens WHERE conta_id = ? ORDER BY criado_em',
      [contaId],
    );
    return linhas.map(paraPersonagem);
  }

  /** O filtro por conta impede que alguém use o personagem de outra pessoa. */
  async buscarPersonagem(id: string, contaId: string): Promise<Personagem | null> {
    const linhas = await this.banco.consultar('SELECT * FROM personagens WHERE id = ? AND conta_id = ?', [
      id, contaId,
    ]);
    return linhas[0] ? paraPersonagem(linhas[0]) : null;
  }

  /** Devolve null se o nome já está em uso. Atributos vêm da classe, nunca do cliente. */
  async criarPersonagem(contaId: string, nome: string, classe: IdClasse): Promise<Personagem | null> {
    const a = CLASSES[classe].atributos;
    const inicio = ZONAS['cidade']!.inicio;
    const linhas = await this.banco.consultar(
      `INSERT INTO personagens (id, conta_id, nome, nome_chave, classe, nivel, xp, ouro,
         forca, destreza, inteligencia, vitalidade, pontos_atributo, pontos_habilidade, zona, x, y, criado_em)
       VALUES (?, ?, ?, ?, ?, 1, 0, 0, ?, ?, ?, ?, 0, 1, 'cidade', ?, ?, ?)
       ON CONFLICT (nome_chave) DO NOTHING RETURNING *`,
      [randomUUID(), contaId, nome, chaveDeNome(nome), classe,
        a.forca, a.destreza, a.inteligencia, a.vitalidade, inicio.x, inicio.y, Date.now()],
    );
    return linhas[0] ? paraPersonagem(linhas[0]) : null;
  }

  async apagarPersonagem(id: string, contaId: string): Promise<boolean> {
    const linhas = await this.banco.consultar(
      'DELETE FROM personagens WHERE id = ? AND conta_id = ? RETURNING id',
      [id, contaId],
    );
    return linhas.length > 0;
  }

  async salvarPosicao(id: string, zona: string, x: number, y: number): Promise<void> {
    await this.banco.consultar('UPDATE personagens SET zona = ?, x = ?, y = ? WHERE id = ?', [zona, x, y, id]);
  }
}
