/** Teste de ponta a ponta: HTTP + WebSocket reais, banco em memória. */
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { MensagemServidor, Personagem } from '@jogo/shared';
import { abrirSqlite } from '../src/db/banco';
import { Balde } from '../src/limite';
import { criarServidor } from '../src/servidor';

let servidor: Awaited<ReturnType<typeof criarServidor>>;
let base: string;

beforeAll(async () => {
  servidor = await criarServidor({ banco: await abrirSqlite(':memory:'), pastaCliente: '.' });
  await new Promise<void>((ok) => servidor.http.listen(0, '127.0.0.1', ok));
  base = `127.0.0.1:${(servidor.http.address() as AddressInfo).port}`;
});
afterAll(() => servidor.encerrar());

async function api(metodo: string, caminho: string, corpo?: unknown, token?: string) {
  const r = await fetch(`http://${base}/api/${caminho}`, {
    method: metodo,
    headers: {
      ...(corpo ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return { status: r.status, dados: (await r.json()) as any };
}

async function novoJogador(usuario: string, nome: string) {
  const { dados } = await api('POST', 'cadastro', { usuario, senha: 'senha-de-teste' });
  const criado = await api('POST', 'personagens', { nome, classe: 'barbaro', nivel: 99 }, dados.token);
  return { token: dados.token as string, personagem: criado.dados.personagem as Personagem };
}

/** Cliente WebSocket que guarda as mensagens e permite esperar por uma delas. */
async function conectar(token: string, personagemId: string) {
  const ws = new WebSocket(`ws://${base}/ws`);
  const recebidas: MensagemServidor[] = [];
  const ouvintes = new Set<() => void>();
  ws.on('message', (d) => {
    recebidas.push(JSON.parse(d.toString()));
    ouvintes.forEach((f) => f());
  });
  await new Promise((ok) => ws.once('open', ok));
  const enviar = (m: unknown) => ws.send(JSON.stringify(m));
  const esperar = <T extends MensagemServidor['t']>(
    t: T,
    filtro: (m: Extract<MensagemServidor, { t: T }>) => boolean = () => true,
  ) =>
    new Promise<Extract<MensagemServidor, { t: T }>>((ok, falha) => {
      const prazo = setTimeout(() => falha(new Error(`sem mensagem ${t}`)), 5000);
      const ver = () => {
        const m = recebidas.find((x) => x.t === t && filtro(x as any));
        if (!m) return;
        clearTimeout(prazo);
        ouvintes.delete(ver);
        ok(m as any);
      };
      ouvintes.add(ver);
      ver();
    });
  enviar({ t: 'entrar', token, personagemId });
  return { ws, enviar, esperar };
}

describe('servidor', () => {
  it('protege a conta e ignora campos forjados', async () => {
    const { token, personagem } = await novoJogador('carla', 'Carla');
    expect(personagem.nivel).toBe(1);
    expect((await api('POST', 'login', { usuario: 'carla', senha: 'errada-123' })).status).toBe(401);
    expect((await api('POST', 'login', { usuario: 'CARLA', senha: 'senha-de-teste' })).status).toBe(200);
    expect((await api('GET', 'personagens')).status).toBe(401);
    expect((await api('POST', 'personagens', { nome: 'Xx', classe: 'mago' }, token)).status).toBe(400);
    expect((await api('POST', 'personagens', { nome: 'Outro', classe: '__proto__' }, token)).status).toBe(400);
  });

  it('sincroniza o movimento entre dois jogadores e respeita a velocidade', async () => {
    const a = await novoJogador('dora', 'Dora');
    const b = await novoJogador('enzo', 'Enzo');
    const ca = await conectar(a.token, a.personagem.id);
    await ca.esperar('bemvindo');
    const cb = await conectar(b.token, b.personagem.id);
    const boasVindas = await cb.esperar('bemvindo');
    expect(boasVindas.jogadores.map((j) => j.nome)).toContain('Dora');
    await ca.esperar('entrou', (m) => m.jogador.nome === 'Enzo');

    const inicio = a.personagem;
    const t0 = Date.now();
    ca.enviar({ t: 'mover', x: inicio.x + 3, y: inicio.y });
    const estado = await cb.esperar('estado', (m) =>
      m.jogadores.some(([id, x]) => id === a.personagem.id && x > inicio.x + 2.9),
    );
    // 3 tiles a ~4,3 tiles/s não podem levar menos de ~0,6 s
    expect(Date.now() - t0).toBeGreaterThan(550);
    expect(estado.jogadores).toHaveLength(2);

    ca.ws.close();
    await cb.esperar('saiu', (m) => m.id === a.personagem.id);
    const salvo = await api('GET', 'personagens', undefined, a.token);
    expect(salvo.dados.personagens[0].x).toBeCloseTo(inicio.x + 3, 1);
    cb.ws.close();
  });

  it('não deixa usar personagem de outra conta', async () => {
    const a = await novoJogador('fabi', 'Fabi');
    const b = await novoJogador('gil', 'Gil');
    const c = await conectar(a.token, b.personagem.id);
    expect((await c.esperar('erro')).codigo).toBe('invalido');
  });

  it('segunda entrada da mesma conta derruba a primeira', async () => {
    const a = await novoJogador('hugo', 'Hugo');
    const c1 = await conectar(a.token, a.personagem.id);
    await c1.esperar('bemvindo');
    const c2 = await conectar(a.token, a.personagem.id);
    expect((await c1.esperar('erro')).codigo).toBe('substituido');
    await c2.esperar('bemvindo');
    c2.ws.close();
  });

  it('recusa WebSocket de outra origem', async () => {
    const ws = new WebSocket(`ws://${base}/ws`, { origin: 'https://site-estranho.example' });
    await expect(new Promise((ok, falha) => (ws.once('open', ok), ws.once('error', falha)))).rejects.toThrow();
  });
});

describe('limite de taxa', () => {
  it('esgota e repõe', () => {
    let t = 0;
    const balde = new Balde(2, 1, () => t);
    expect([balde.consumir(), balde.consumir(), balde.consumir()]).toEqual([true, true, false]);
    t = 1000;
    expect(balde.consumir()).toBe(true);
  });
});
