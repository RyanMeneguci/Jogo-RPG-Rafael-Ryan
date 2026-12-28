import { PGlite } from '@electric-sql/pglite';
import { gerarItem, progressoVazio } from '@jogo/shared';
import { describe, expect, it } from 'vitest';
import { abrirSqlite, paraPostgres, type Banco } from '../src/db/banco';
import { Repositorio } from '../src/db/repositorio';
import { Mundo } from '../src/jogo/mundo';
import { migrar } from '../src/db/schema';

/** PostgreSQL real compilado para WebAssembly: testa o SQL sem instalar servidor. */
async function abrirPglite(): Promise<Banco> {
  const db = new PGlite();
  return {
    async consultar<T>(sql: string, params: unknown[] = []) {
      return (await db.query(paraPostgres(sql), params)).rows as T[];
    },
    async transacao(comandos) {
      await db.transaction(async (tx) => {
        for (const [sql, params] of comandos) await tx.query(paraPostgres(sql), params);
      });
    },
    fechar: () => db.close(),
  };
}

for (const [motor, abrir] of [
  ['SQLite', () => abrirSqlite(':memory:')],
  ['PostgreSQL', abrirPglite],
] as const) {
  describe(`repositório em ${motor}`, () => {
    it('cria conta, sessão e personagem, e isola contas', async () => {
      const banco = await abrir();
      await migrar(banco);
      await migrar(banco); // repetir não pode falhar
      const repo = new Repositorio(banco);

      const ana = (await repo.criarConta('Ana', 'hash'))!;
      const bia = (await repo.criarConta('bia', 'hash'))!;
      expect(await repo.criarConta('ANA', 'hash')).toBeNull();

      await repo.criarSessao('t1', ana, Date.now() + 1000);
      await repo.criarSessao('t2', ana, Date.now() - 1000);
      expect(await repo.contaDaSessao('t1')).toBe(ana);
      expect(await repo.contaDaSessao('t2')).toBeNull();

      const p = (await repo.criarPersonagem(ana, 'Brasa', 'mago'))!;
      expect(p.atributos.inteligencia).toBe(17);
      expect(p.vida).toBeNull();
      expect(await repo.criarPersonagem(bia, 'brasa', 'monge')).toBeNull();
      expect(await repo.buscarPersonagem(p.id, bia)).toBeNull();
      expect(await repo.apagarPersonagem(p.id, bia)).toBe(false);

      const item = gerarItem({ id: 'i1', nivel: 3, classe: 'mago', raridade: 'raro' });
      const dados = { ...progressoVazio(), inventario: [item, null], kit: true };
      const progresso = {
        zona: 'cidade', x: 20.5, y: 21.25, vida: 42, ouro: 7, nivel: 3, xp: 50, atributos: { ...p.atributos, forca: 9 },
        pontosAtributo: 2, pontosHabilidade: 1, dados: JSON.stringify(dados),
      };
      const anuncio = { id: 'a1', vendedorId: p.id, vendedor: 'Brasa', item, preco: 500, expira: 99 };
      const carta = { id: 'c1', personagemId: p.id, ouro: 9, item, motivo: 'teste' };
      await repo.gravar([{ id: p.id, p: progresso }], [{ t: 'anunciar', anuncio }, { t: 'carta', carta }]);
      // Repetir o lote (queda logo após o COMMIT) não falha nem duplica.
      await repo.gravar([{ id: p.id, p: progresso }], [{ t: 'anunciar', anuncio }, { t: 'carta', carta }]);
      expect(await repo.buscarPersonagem(p.id, ana)).toMatchObject({ x: 20.5, nivel: 3, vida: 42, ouro: 7, inventario: [item, null], kit: true });
      expect(await repo.listarAnuncios()).toEqual([anuncio]);
      expect(await repo.correioDe(p.id)).toEqual([carta]);
      // Um erro no meio desfaz o lote inteiro.
      await expect(repo.gravar([{ id: p.id, p: { ...progresso, ouro: 999 } }], [
        { t: 'remover', id: 'a1' }, { t: 'carta', carta: { ...carta, id: 'c2', motivo: null as never } },
      ])).rejects.toThrow();
      expect((await repo.buscarPersonagem(p.id, ana))!.ouro).toBe(7);
      expect(await repo.listarAnuncios()).toHaveLength(1);
      expect(await repo.apagarPersonagem(p.id, ana)).toBe(true);
      expect(await repo.listarPersonagens(ana)).toEqual([]);
      await banco.fechar();
    });

    it('personagem criado na Fase 1 sobrevive à atualização e recebe a arma inicial', async () => {
      const banco = await abrir();
      await migrar(banco, 1);
      await banco.consultar("INSERT INTO contas VALUES ('c', 'Ana', 'ana', 'h', 1)");
      await banco.consultar("INSERT INTO personagens VALUES ('p', 'c', 'Brasa', 'brasa', 'mago', 1, 0, 0, 6, 8, 17, 9, 0, 0, 'cidade', 24, 26, 1)");
      await migrar(banco);
      const p = (await new Repositorio(banco).buscarPersonagem('p', 'c'))!;
      expect(p).toMatchObject({ nome: 'Brasa', vida: null, ...progressoVazio() });
      const mundo = new Mundo(async () => {});
      const j = mundo.entrar('c', p, { enviar() {}, encerrar() {} });
      expect(j.personagem.equipados.arma).toBeDefined();
      await banco.fechar();
    });
  });
}
