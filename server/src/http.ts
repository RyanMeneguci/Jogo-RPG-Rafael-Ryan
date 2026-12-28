import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { MAX_PERSONAGENS_POR_CONTA, ehClasse, validarNomePersonagem } from '@jogo/shared';
import type { Autenticacao } from './auth';
import type { Repositorio } from './db/repositorio';
import { ErroHttp } from './erros';
import { LimitePorChave } from './limite';
import type { Mundo } from './jogo/mundo';

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

export interface OpcoesHttp {
  auth: Autenticacao;
  repo: Repositorio;
  mundo: Mundo;
  pastaCliente: string;
  confiarProxy: boolean;
}

async function lerCorpo(req: IncomingMessage): Promise<Record<string, unknown>> {
  // Exigir JSON impede que formulários de outros sites chamem a API.
  if (!req.headers['content-type']?.startsWith('application/json')) throw new ErroHttp(415, 'Envie JSON');
  const partes: Buffer[] = [];
  let tamanho = 0;
  for await (const parte of req) {
    tamanho += (parte as Buffer).length;
    if (tamanho > 8192) throw new ErroHttp(413, 'Requisição grande demais');
    partes.push(parte as Buffer);
  }
  try {
    const corpo = JSON.parse(Buffer.concat(partes).toString('utf8'));
    if (typeof corpo === 'object' && corpo !== null) return corpo;
  } catch {
    // cai no erro abaixo
  }
  throw new ErroHttp(400, 'JSON inválido');
}

export function criarTratadorHttp({ auth, repo, mundo, pastaCliente, confiarProxy }: OpcoesHttp) {
  // Cadastro e login: 10 de rajada, 1 a cada 5 s por IP.
  const limiteAuth = new LimitePorChave(10, 0.2);
  const raiz = resolve(pastaCliente);

  const ip = (req: IncomingMessage) =>
    (confiarProxy && String(req.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim()) ||
    req.socket.remoteAddress ||
    '?';

  const tokenDe = (req: IncomingMessage) => req.headers.authorization?.replace(/^Bearer /, '') ?? '';

  async function contaDe(req: IncomingMessage): Promise<string> {
    const contaId = await auth.contaDoToken(tokenDe(req));
    if (!contaId) throw new ErroHttp(401, 'Sessão expirada, entre novamente');
    return contaId;
  }

  async function api(req: IncomingMessage, caminho: string): Promise<unknown> {
    const rota = `${req.method} ${caminho}`;

    if (rota === 'POST /api/cadastro' || rota === 'POST /api/login') {
      if (!limiteAuth.consumir(ip(req))) throw new ErroHttp(429, 'Muitas tentativas, aguarde um pouco');
      const { usuario, senha } = await lerCorpo(req);
      const token = rota === 'POST /api/cadastro' ? await auth.cadastrar(usuario, senha) : await auth.entrar(usuario, senha);
      return { token };
    }
    if (rota === 'POST /api/sair') {
      await auth.sair(tokenDe(req));
      return {};
    }
    if (rota === 'GET /api/personagens') {
      return { personagens: await repo.listarPersonagens(await contaDe(req)) };
    }
    if (rota === 'POST /api/personagens') {
      const contaId = await contaDe(req);
      const { nome, classe } = await lerCorpo(req);
      const erro = validarNomePersonagem(nome);
      if (erro) throw new ErroHttp(400, erro);
      if (!ehClasse(classe)) throw new ErroHttp(400, 'Classe inválida');
      if ((await repo.listarPersonagens(contaId)).length >= MAX_PERSONAGENS_POR_CONTA) {
        throw new ErroHttp(409, `Limite de ${MAX_PERSONAGENS_POR_CONTA} personagens`);
      }
      const personagem = await repo.criarPersonagem(contaId, nome as string, classe);
      if (!personagem) throw new ErroHttp(409, 'Este nome já está em uso');
      return { personagem };
    }
    const alvo = /^\/api\/personagens\/([\w-]+)$/.exec(caminho);
    if (req.method === 'DELETE' && alvo) {
      const contaId = await contaDe(req);
      if (mundo.estaOnline(alvo[1]!)) throw new ErroHttp(409, 'Personagem está online');
      if (!(await repo.apagarPersonagem(alvo[1]!, contaId))) throw new ErroHttp(404, 'Personagem não encontrado');
      return {};
    }
    throw new ErroHttp(404, 'Rota não encontrada');
  }

  /** Serve o cliente compilado (produção). */
  async function arquivo(caminho: string, res: ServerResponse) {
    let alvo = resolve(join(raiz, caminho === '/' ? 'index.html' : caminho));
    if (!alvo.startsWith(raiz + sep)) alvo = join(raiz, 'index.html');
    const info = await stat(alvo).catch(() => null);
    if (!info?.isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Não encontrado. Em desenvolvimento, abra http://localhost:5173');
      return;
    }
    res.writeHead(200, {
      'content-type': TIPOS[extname(alvo)] ?? 'application/octet-stream',
      'x-content-type-options': 'nosniff',
    });
    createReadStream(alvo).pipe(res);
  }

  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const caminho = new URL(req.url ?? '/', 'http://local').pathname;
      if (!caminho.startsWith('/api/')) return await arquivo(caminho, res);
      const resposta = await api(req, caminho);
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(resposta));
    } catch (e) {
      const conhecido = e instanceof ErroHttp;
      if (!conhecido) console.error(e);
      res.writeHead(conhecido ? e.status : 500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ erro: conhecido ? e.message : 'Erro interno' }));
    }
  };
}
