import { fileURLToPath } from 'node:url';
import { abrirPostgres, abrirSqlite } from './db/banco';
import { criarServidor } from './servidor';

const raiz = (caminho: string) => fileURLToPath(new URL(`../../${caminho}`, import.meta.url));

const porta = Number(process.env['PORT'] || 3000);
const url = process.env['DATABASE_URL'];
const banco = url ? await abrirPostgres(url) : await abrirSqlite(raiz('data/jogo.db'));

const { http, encerrar } = await criarServidor({
  banco,
  pastaCliente: raiz('client/dist'),
  origensPermitidas: (process.env['ALLOWED_ORIGINS'] ?? '').split(',').filter(Boolean),
  confiarProxy: Boolean(process.env['TRUST_PROXY']),
});

http.listen(porta, () => {
  console.log(`Servidor em http://localhost:${porta} (banco: ${url ? 'PostgreSQL' : 'SQLite'})`);
});

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sinal, () => void encerrar().then(() => process.exit(0)));
}
