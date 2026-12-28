import { randomUUID } from 'node:crypto';
import { CLASSES, ZONAS, chaveDeNome, progressoVazio, type IdClasse, type Personagem } from '@jogo/shared';
import type { Progresso } from '../jogo/mundo';
import type { AnuncioSalvo, Carta, Lancamento } from '../jogo/leilao';
import type { Banco, Comando } from './banco';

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
    vida: l.vida === null ? null : Number(l.vida),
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
    ...progressoVazio(),
    ...(l.dados ? JSON.parse(l.dados) : {}),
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

  async listarAnuncios(): Promise<AnuncioSalvo[]> {
    const linhas = await this.banco.consultar<any>('SELECT * FROM leilao');
    return linhas.map((l) => ({
      id: l.id, vendedorId: l.vendedor_id, vendedor: l.vendedor, item: JSON.parse(l.item), preco: Number(l.preco), expira: Number(l.expira),
    }));
  }

  async correioDe(personagemId: string): Promise<Carta[]> {
    const linhas = await this.banco.consultar<any>('SELECT * FROM correio WHERE personagem_id = ?', [personagemId]);
    return linhas.map((l) => ({
      id: l.id, personagemId, ouro: Number(l.ouro), item: l.item ? JSON.parse(l.item) : null, motivo: l.motivo,
    }));
  }

  /**
   * Grava personagens e movimentos do leilão numa transação só. Se o servidor cair,
   * o banco fica inteiro num instante anterior: nenhum item é duplicado ou perdido pela metade.
   */
  async gravar(progressos: { id: string; p: Progresso }[], lancamentos: Lancamento[]): Promise<void> {
    const comandos: Comando[] = progressos.map(({ id, p }) => [
      `UPDATE personagens SET zona = ?, x = ?, y = ?, vida = ?, ouro = ?, nivel = ?, xp = ?, forca = ?, destreza = ?,
         inteligencia = ?, vitalidade = ?, pontos_atributo = ?, pontos_habilidade = ?, dados = ? WHERE id = ?`,
      [p.zona, p.x, p.y, p.vida, p.ouro, p.nivel, p.xp, p.atributos.forca, p.atributos.destreza, p.atributos.inteligencia,
        p.atributos.vitalidade, p.pontosAtributo, p.pontosHabilidade, p.dados, id],
    ]);
    // ON CONFLICT: se a conexão cair logo após o COMMIT, repetir o lote não pode falhar.
    for (const l of lancamentos) {
      switch (l.t) {
        case 'anunciar': {
          const a = l.anuncio;
          comandos.push(['INSERT INTO leilao (id, vendedor_id, vendedor, item, preco, expira) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
            [a.id, a.vendedorId, a.vendedor, JSON.stringify(a.item), a.preco, a.expira]]);
          break;
        }
        case 'remover':
          comandos.push(['DELETE FROM leilao WHERE id = ?', [l.id]]);
          break;
        case 'carta': {
          const c = l.carta;
          comandos.push(['INSERT INTO correio (id, personagem_id, ouro, item, motivo) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
            [c.id, c.personagemId, c.ouro, c.item && JSON.stringify(c.item), c.motivo]]);
          break;
        }
        case 'lida':
          comandos.push(['DELETE FROM correio WHERE id = ?', [l.id]]);
      }
    }
    await this.banco.transacao(comandos);
  }
}
