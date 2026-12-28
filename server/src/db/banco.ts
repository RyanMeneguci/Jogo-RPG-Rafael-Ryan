import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Interface mínima de banco. O SQL usa "?" como parâmetro nos dois motores.
 */
export interface Banco {
  consultar<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  fechar(): Promise<void>;
}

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
    async fechar() {
      await pool.end();
    },
  };
}
