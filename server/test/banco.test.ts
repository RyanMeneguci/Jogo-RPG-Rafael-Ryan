import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { abrirSqlite, paraPostgres, type Banco } from '../src/db/banco';
import { Repositorio } from '../src/db/repositorio';
import { migrar } from '../src/db/schema';

/** PostgreSQL real compilado para WebAssembly: testa o SQL sem instalar servidor. */
async function abrirPglite(): Promise<Banco> {
  const db = new PGlite();
  return {
    async consultar<T>(sql: string, params: unknown[] = []) {
      return (await db.query(paraPostgres(sql), params)).rows as T[];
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
      expect(await repo.criarPersonagem(bia, 'brasa', 'monge')).toBeNull();
      expect(await repo.buscarPersonagem(p.id, bia)).toBeNull();
      expect(await repo.apagarPersonagem(p.id, bia)).toBe(false);

      await repo.salvarPosicao(p.id, 'cidade', 20.5, 21.25);
      expect(await repo.buscarPersonagem(p.id, ana)).toMatchObject({ x: 20.5, y: 21.25, nivel: 1 });
      expect(await repo.apagarPersonagem(p.id, ana)).toBe(true);
      expect(await repo.listarPersonagens(ana)).toEqual([]);
      await banco.fechar();
    });
  });
}
