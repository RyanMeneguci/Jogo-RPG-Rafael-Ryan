import {
  ATRASO_INTERPOLACAO_MS, ZONAS,
  type JogadorPublico, type MensagemServidor, type Personagem, type Zona,
} from '@jogo/shared';
import { sessao } from '../api';
import { app, el } from '../dom';
import { criarHud } from '../jogo/hud';
import { posicaoEm, registrar, type Amostra } from '../jogo/interpolacao';
import { Rede } from '../rede';
import { desenharCena, type Ator } from '../render/cena';
import { paraMundo, paraTela } from '../render/iso';
import { desenharMinimapa } from '../render/minimapa';
import { telaConta } from './conta';
import { telaPersonagens } from './personagens';

interface Entidade {
  info: JogadorPublico;
  amostras: Amostra[];
  andando: boolean;
}

/** Tela do jogo: recebe o estado do servidor, desenha e envia intenções. */
export function telaJogo(personagemId: string): void {
  const canvas = el('canvas', { className: 'mundo' });
  const ctx = canvas.getContext('2d')!;
  const hud = criarHud(() => sair(() => void telaPersonagens()));
  app().replaceChildren(el('main', { className: 'jogo' }, canvas, hud.raiz));
  const ctxMinimapa = hud.minimapa.getContext('2d')!;

  const entidades = new Map<string, Entidade>();
  let eu: Personagem | null = null;
  let zona: Zona = ZONAS['cidade']!;
  /** Diferença estimada entre o relógio do servidor e o do navegador. */
  let desvio = 0;
  let foco = { x: zona.inicio.x, y: zona.inicio.y };
  let marcador: { x: number; y: number } | null = null;
  let mouse = { x: 0, y: 0 };
  let segurando = false;
  let ativo = true;

  const adicionar = (info: JogadorPublico, tempo: number) =>
    entidades.set(info.id, { info, amostras: [{ tempo, x: info.x, y: info.y }], andando: false });

  function receber(m: MensagemServidor) {
    switch (m.t) {
      case 'bemvindo': {
        eu = m.personagem;
        zona = ZONAS[eu.zona]!;
        desvio = m.tempo - performance.now();
        entidades.clear();
        const { id, nome, classe, nivel, x, y } = eu;
        adicionar({ id, nome, classe, nivel, x, y }, m.tempo);
        for (const j of m.jogadores) adicionar(j, m.tempo);
        foco = { x, y };
        hud.personagem(eu);
        hud.status.textContent = '';
        hud.registrar(`Você chegou a ${zona.nome}.`);
        break;
      }
      case 'entrou':
        adicionar(m.jogador, performance.now() + desvio);
        hud.registrar(`${m.jogador.nome} chegou.`);
        break;
      case 'saiu': {
        const nome = entidades.get(m.id)?.info.nome;
        if (entidades.delete(m.id) && nome) hud.registrar(`${nome} partiu.`);
        break;
      }
      case 'estado': {
        // Suaviza o desvio para absorver a variação de latência.
        desvio += (m.tempo - performance.now() - desvio) * 0.05;
        for (const [id, x, y, andando] of m.jogadores) {
          const e = entidades.get(id);
          if (!e) continue;
          registrar(e.amostras, { tempo: m.tempo, x, y });
          e.andando = andando === 1;
        }
        break;
      }
      case 'erro':
        if (m.codigo === 'sessao') {
          sair(() => {
            sessao.token = null;
            telaConta(m.msg);
          });
        } else sair(() => void telaPersonagens(m.msg));
        break;
    }
  }

  const rede = new Rede(
    () => rede.enviar({ t: 'entrar', token: sessao.token ?? '', personagemId }),
    receber,
    () => (hud.status.textContent = 'Conexão perdida. Reconectando…'),
  );

  /** Converte o ponteiro em destino no mundo e envia a intenção de mover. */
  function moverParaMouse() {
    const r = canvas.getBoundingClientRect();
    const camera = paraTela(foco.x, foco.y);
    const destino = paraMundo(mouse.x - r.left - r.width / 2 + camera.x, mouse.y - r.top - r.height / 2 + camera.y);
    marcador = destino;
    rede.enviar({ t: 'mover', x: destino.x, y: destino.y });
  }

  canvas.onpointerdown = (ev) => {
    if (ev.button !== 0) return;
    mouse = { x: ev.clientX, y: ev.clientY };
    segurando = true;
    canvas.setPointerCapture(ev.pointerId);
    moverParaMouse();
  };
  canvas.onpointermove = (ev) => (mouse = { x: ev.clientX, y: ev.clientY });
  canvas.onpointerup = canvas.onpointercancel = () => (segurando = false);
  canvas.oncontextmenu = (ev) => ev.preventDefault();
  // Segurar o botão continua andando na direção do cursor.
  const repetidor = window.setInterval(() => segurando && moverParaMouse(), 150);

  const redimensionar = () => {
    const escala = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * escala);
    canvas.height = Math.round(canvas.clientHeight * escala);
  };
  window.addEventListener('resize', redimensionar);
  redimensionar();

  function quadro(agora: number) {
    if (!ativo) return;
    const tempo = performance.now() + desvio - ATRASO_INTERPOLACAO_MS;
    const atores: Ator[] = [...entidades.values()].map((e) => ({
      ...posicaoEm(e.amostras, tempo),
      nome: e.info.nome,
      classe: e.info.classe,
      proprio: e.info.id === eu?.id,
      andando: e.andando,
    }));
    const proprio = atores.find((a) => a.proprio);
    if (proprio) {
      foco = { x: proprio.x, y: proprio.y };
      if (marcador && Math.hypot(marcador.x - proprio.x, marcador.y - proprio.y) < 0.2) marcador = null;
    }
    desenharCena(ctx, zona, atores, foco, marcador, agora);
    desenharMinimapa(ctxMinimapa, zona, atores);
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);

  function sair(depois: () => void) {
    ativo = false;
    clearInterval(repetidor);
    window.removeEventListener('resize', redimensionar);
    rede.fechar();
    depois();
  }
}
