import { createServer } from 'node:http';
import { TICKS_POR_SEGUNDO } from '@jogo/shared';
import { Autenticacao } from './auth';
import type { Banco } from './db/banco';
import { Repositorio } from './db/repositorio';
import { migrar } from './db/schema';
import { criarTratadorHttp } from './http';
import { Mundo } from './jogo/mundo';
import { criarRede } from './rede';

export interface Opcoes {
  banco: Banco;
  pastaCliente: string;
  origensPermitidas?: string[];
  confiarProxy?: boolean;
}

/** Monta o servidor completo sem abrir porta, para que os testes usem o mesmo código. */
export async function criarServidor({ banco, pastaCliente, origensPermitidas = [], confiarProxy = false }: Opcoes) {
  await migrar(banco);
  const repo = new Repositorio(banco);
  const auth = new Autenticacao(repo);
  const mundo = new Mundo((progressos, lancamentos) => repo.gravar(progressos, lancamentos));
  for (const a of await repo.listarAnuncios()) mundo.leilao.anuncios.set(a.id, a);
  const http = createServer(criarTratadorHttp({ auth, repo, mundo, pastaCliente, confiarProxy }));
  const wss = criarRede(http, { auth, repo, mundo, origensPermitidas });

  // Loop de simulação com dt medido (limitado para não "teleportar" após travadas).
  let anterior = performance.now();
  const tick = setInterval(() => {
    const agora = performance.now();
    mundo.tick(Math.min((agora - anterior) / 1000, 0.25));
    anterior = agora;
  }, 1000 / TICKS_POR_SEGUNDO);
  const autosave = setInterval(() => void mundo.gravar(), 10_000);

  async function encerrar() {
    clearInterval(tick);
    clearInterval(autosave);
    await mundo.gravar();
    for (const c of wss.clients) c.terminate();
    wss.close();
    await new Promise((ok) => http.close(ok));
    await banco.fechar();
  }

  return { http, mundo, encerrar };
}
