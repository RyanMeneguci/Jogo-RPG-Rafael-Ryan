import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { lerMensagemCliente, type MensagemServidor } from '@jogo/shared';
import type { Autenticacao } from './auth';
import type { Repositorio } from './db/repositorio';
import type { Conexao, Jogador, Mundo } from './jogo/mundo';
import { Balde } from './limite';

export interface OpcoesRede {
  auth: Autenticacao;
  repo: Repositorio;
  mundo: Mundo;
  origensPermitidas: string[];
}

/** Só aceita conexões vindas da própria página do jogo (ou de clientes sem navegador). */
export function origemPermitida(req: IncomingMessage, extras: string[]): boolean {
  const origem = req.headers.origin;
  if (!origem) return true;
  if (extras.includes(origem)) return true;
  try {
    return new URL(origem).host === req.headers.host;
  } catch {
    return false;
  }
}

export function criarRede(servidor: Server, { auth, repo, mundo, origensPermitidas }: OpcoesRede) {
  const wss = new WebSocketServer({
    server: servidor,
    path: '/ws',
    maxPayload: 2048,
    verifyClient: ({ req }: { req: IncomingMessage }) => origemPermitida(req, origensPermitidas),
  });

  // Fila por conta: duas entradas simultâneas nunca se intercalam.
  const filas = new Map<string, Promise<unknown>>();
  const naFila = <T>(chave: string, tarefa: () => Promise<T>): Promise<T> => {
    const p = (filas.get(chave) ?? Promise.resolve()).catch(() => {}).then(tarefa);
    filas.set(chave, p);
    return p;
  };

  wss.on('connection', (ws: WebSocket) => {
    let jogador: Jogador | null = null;
    let entrando = false;
    const balde = new Balde(40, 20);
    // Quem não se autentica em 10 s é desconectado.
    const prazo = setTimeout(() => ws.close(), 10_000);

    const conexao: Conexao = {
      enviar(m: MensagemServidor) {
        // Cliente que não consome os dados é descartado em vez de acumular memória.
        if (ws.bufferedAmount > 512 * 1024) return ws.terminate();
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
      },
      encerrar: () => ws.close(),
    };

    async function entrar(token: string, personagemId: string) {
      const contaId = await auth.contaDoToken(token);
      if (!contaId) {
        conexao.enviar({ t: 'erro', codigo: 'sessao', msg: 'Sessão expirada' });
        return ws.close();
      }
      await naFila(contaId, async () => {
        await mundo.desconectarConta(contaId);
        if (mundo.temPendencia(personagemId)) {
          // O banco falhou ao gravar a sessão anterior: entrar agora carregaria dados velhos.
          conexao.enviar({ t: 'erro', codigo: 'invalido', msg: 'Ainda salvando seu progresso. Tente de novo em instantes.' });
          return ws.close();
        }
        const personagem = await repo.buscarPersonagem(personagemId, contaId);
        if (!personagem) {
          conexao.enviar({ t: 'erro', codigo: 'invalido', msg: 'Personagem não encontrado' });
          return ws.close();
        }
        const correio = await repo.correioDe(personagemId);
        if (ws.readyState !== ws.OPEN) return;
        clearTimeout(prazo);
        jogador = mundo.entrar(contaId, personagem, conexao, correio);
      });
    }

    ws.on('message', (dados) => {
      if (!balde.consumir()) return;
      const m = lerMensagemCliente(dados.toString());
      if (!m) return;
      if (m.t === 'entrar') {
        if (entrando) return;
        entrando = true;
        entrar(m.token, m.personagemId).catch((e) => {
          console.error(e);
          ws.close();
        });
      } else if (m.t === 'ping') {
        conexao.enviar({ t: 'pong', c: m.c, tempo: Date.now() });
      } else if (jogador) {
        mundo.comando(jogador, m);
      }
    });

    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      clearTimeout(prazo);
      if (jogador) void mundo.remover(jogador);
    });
  });

  return wss;
}
