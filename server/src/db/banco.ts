import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Interface mínima de banco. O SQL usa "?" como parâmetro nos dois motores.
 */
export interface Banco {
  consultar<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Executa tudo ou nada. */
  transacao(comandos: Comando[]): Promise<void>;
  fechar(): Promise<void>;
}

export type Comando = [sql: string, params: unknown[]];

/** Converte "?" em "$1, $2..." para o PostgreSQL. Não use "?" dentro de literais. */
export function paraPostgres(sql: string): string {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
}

export async function abrirSqlite(arquivo: string): Promise<Banco> {
  const { DatabaseSync } = await import('node:sqlite');
  if (arquivo !== ':memory:') mkdirSync(dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return {
    async consultar<T>(sql: string, params: unknown[] = []) {
      return db.prepare(sql).all(...(params as (string | number | null)[])) as T[];
    },
    async transacao(comandos) {
      // Sem await no meio: nenhuma outra consulta entra nesta transação.
      db.exec('BEGIN');
      try {
        for (const [sql, params] of comandos) db.prepare(sql).run(...(params as (string | number | null)[]));
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    async fechar() {
      db.close();
    },
  };
}

export async function abrirPostgres(url: string): Promise<Banco> {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url });
  // Sem este ouvinte, uma conexão ociosa derrubada encerraria o processo.
  pool.on('error', (e) => console.error('Erro no pool do PostgreSQL:', e.message));
  return {
    async consultar<T>(sql: string, params: unknown[] = []) {
      return (await pool.query(paraPostgres(sql), params)).rows as T[];
    },
    async transacao(comandos) {
      const cliente = await pool.connect();
      let falha: Error | undefined;
      try {
        await cliente.query('BEGIN');
        for (const [sql, params] of comandos) await cliente.query(paraPostgres(sql), params);
        await cliente.query('COMMIT');
      } catch (e) {
        falha = e as Error;
        await cliente.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        // Conexão com erro é descartada em vez de voltar ao pool.
        cliente.release(falha);
      }
    },
    async fechar() {
      await pool.end();
    },
  };
}
