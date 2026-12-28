import {
  ATRASO_INTERPOLACAO_MS, CLASSES, RARIDADES, ZONAS, obterZona,
  type Entidade, type Evento, type ItemChao, type MensagemServidor, type Npc, type Personagem, type Ponto, type Zona,
} from '@jogo/shared';
import { sessao } from '../api';
import { app, el } from '../dom';
import { esconderDica } from '../jogo/dica';
import { criarHud } from '../jogo/hud';
import { posicaoEm, registrar, type Amostra } from '../jogo/interpolacao';
import { criarPaineis } from '../jogo/paineis';
import { criarSocial } from '../jogo/social';
import { Rede } from '../rede';
import { alturaAtor, desenharCena, type Ator } from '../render/cena';
import { Efeitos } from '../render/efeitos';
import { paraMundo, paraTela } from '../render/iso';
import { desenharMinimapa } from '../render/minimapa';
import { telaConta } from './conta';
import { telaPersonagens } from './personagens';

interface Registro {
  info: Entidade;
  amostras: Amostra[];
  andando: boolean;
}

/** Tela do jogo: recebe o estado do servidor, desenha e envia intenções. */
export function telaJogo(personagemId: string): void {
  const canvas = el('canvas', { className: 'mundo' });
  const ctx = canvas.getContext('2d')!;
  const hud = criarHud({
    sair: () => sair(() => void telaPersonagens()),
    habilidade: (i) => usar(i),
    pocao: () => rede.enviar({ t: 'pocao' }),
    renascer: () => rede.enviar({ t: 'renascer' }),
    painel: (nome) => paineis.alternar(nome),
    retornar: () => rede.enviar({ t: 'retornar' }),
  });
  const paineis = criarPaineis((m) => rede.enviar(m));
  const social = criarSocial((m) => rede.enviar(m), () => eu?.nome ?? '');
  // Antes da tela de morte, que cobre tudo.
  hud.raiz.lastElementChild!.before(...social.nos, ...paineis.nos);
  app().replaceChildren(el('main', { className: 'jogo' }, canvas, hud.raiz));
  const ctxMinimapa = hud.minimapa.getContext('2d')!;

  const entidades = new Map<string, Registro>();
  let atores: Ator[] = [];
  let eu: Personagem | null = null;
  let zona: Zona = ZONAS['cidade']!;
  /** Diferença estimada entre o relógio do servidor e o do navegador. */
  let desvio = 0;
  let foco = { x: zona.inicio.x, y: zona.inicio.y };
  let marcador: { x: number; y: number } | null = null;
  let mouse = { x: 0, y: 0 };
  let segurando = false;
  /** Inimigo escolhido pelo clique; enquanto viver, segurar o botão não troca por movimento. */
  let alvo: string | null = null;
  let ativo = true;
  let chao: ItemChao[] = [];
  /** NPC ou item para onde o personagem está indo. */
  let destino: { t: 'npc'; npc: Npc } | { t: 'item'; item: ItemChao } | null = null;

  const efeitos = new Efeitos((id) => atores.find((a) => a.id === id) ?? entidades.get(id)?.info ?? null);

  const adicionar = (info: Entidade, tempo: number) =>
    entidades.set(info.id, { info, amostras: [{ tempo, x: info.x, y: info.y }], andando: false });

  function receber(m: MensagemServidor) {
    const agora = performance.now();
    switch (m.t) {
      case 'bemvindo':
        eu = m.personagem;
        zona = obterZona(eu.zona)!;
        desvio = m.tempo - agora;
        entidades.clear();
        efeitos.limpar();
        atores = [];
        alvo = marcador = null;
        for (const e of m.entidades) adicionar(e, m.tempo);
        foco = { x: eu.x, y: eu.y };
        hud.personagem(eu);
        chao = [];
        destino = null;
        paineis.ficha(eu);
        if (paineis.npcAberto()) paineis.fecharLado();
        atualizarVida();
        hud.recurso(m.recurso);
        m.recargas.forEach((s, i) => s && hud.recarga(i, s, agora));
        hud.status.textContent = '';
        hud.registrar(`Você está em: ${zona.nome}.`, 'sistema');
        if (zona.segura) hud.registrar('O portal a leste leva aos Campos de Cinza.', 'sistema');
        break;
      case 'ficha':
        eu = m.personagem;
        hud.ficha(eu);
        paineis.ficha(eu);
        break;
      case 'chao':
        for (const i of m.itens) {
          if (!chao.some((c) => c.id === i.id)) hud.registrar(`Caiu: ${i.item.nome} (${RARIDADES[i.item.raridade].nome}).`, 'sistema');
        }
        chao = m.itens;
        break;
      case 'loja':
        paineis.loja(m.itens);
        break;
      case 'leilao':
        paineis.leilao(m.anuncios);
        break;
      case 'troca':
        paineis.troca(m);
        break;
      case 'fimTroca':
        paineis.troca(null);
        break;
      case 'chat':
        social.chat(m.canal, m.de, m.msg);
        break;
      case 'grupo':
        social.grupo(m.membros);
        break;
      case 'convite':
        social.convite(m.tipo, m.de);
        break;
      case 'estado':
        // Suaviza o desvio para absorver a variação de latência.
        desvio += (m.tempo - agora - desvio) * 0.05;
        for (const e of m.novas ?? []) {
          // Quem já é conhecido só atualiza os dados, sem quebrar a interpolação.
          const conhecido = entidades.get(e.id);
          if (conhecido) conhecido.info = e;
          else adicionar(e, m.tempo);
        }
        // Eventos antes das saídas: o golpe final ainda precisa da posição do alvo.
        for (const ev of m.ev ?? []) {
          anotar(ev);
          efeitos.receber(ev, personagemId, agora);
        }
        for (const [id, x, y, andando, vida, status] of m.e ?? []) {
          const e = entidades.get(id);
          if (!e) continue;
          registrar(e.amostras, { tempo: m.tempo, x, y });
          e.andando = andando === 1;
          e.info.vida = vida;
          e.info.status = status;
        }
        for (const id of m.saiu ?? []) entidades.delete(id);
        if (m.recurso !== undefined) hud.recurso(m.recurso);
        atualizarVida();
        break;
      case 'recarga':
        hud.recarga(m.i, m.s, agora);
        break;
      case 'aviso':
        hud.aviso(m.msg);
        break;
      case 'morreu':
        segurando = false;
        alvo = marcador = null;
        hud.morreu(m.por, m.ouroPerdido);
        hud.registrar(`Você foi derrotado por ${m.por}.`, 'sofrido');
        break;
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

  function atualizarVida() {
    const e = entidades.get(personagemId);
    if (e) hud.vida(e.info.vida, e.info.vidaMax);
  }

  /** Log de combate: só o que envolve o próprio jogador. */
  function anotar(ev: Evento) {
    if (ev.e === 'dano') {
      const nome = entidades.get(ev.id)?.info.nome ?? 'alvo';
      if (ev.id === personagemId) {
        const de = ev.de && ev.de !== ev.id ? entidades.get(ev.de)?.info.nome : null;
        hud.registrar(`${de ?? 'Um inimigo'} causou ${ev.v} em você.`, 'sofrido');
      } else if (ev.de === personagemId) hud.registrar(`${ev.v}${ev.critico ? ' (crítico)' : ''} em ${nome}.`, 'causado');
    } else if (ev.e === 'morte' && ev.id !== personagemId) {
      const info = entidades.get(ev.id)?.info;
      if (info) hud.registrar(`${info.nome} caiu.`, 'sistema');
    } else if (ev.e === 'nivel' && ev.id === personagemId) {
      hud.aviso(`Nível ${ev.v}!`);
      hud.registrar(`Você chegou ao nível ${ev.v}.`, 'sistema');
    }
  }

  const rede = new Rede(
    () => rede.enviar({ t: 'entrar', token: sessao.token ?? '', personagemId }),
    receber,
    () => (hud.status.textContent = 'Conexão perdida. Reconectando…'),
  );

  // ---------- Entrada ----------

  /** Posição do cursor em pixels relativos à origem do mundo. */
  function cursorNaTela() {
    const r = canvas.getBoundingClientRect();
    const camera = paraTela(foco.x, foco.y);
    return { x: mouse.x - r.left - r.width / 2 + camera.x, y: mouse.y - r.top - r.height / 2 + camera.y };
  }
  function cursorNoMundo() {
    const c = cursorNaTela();
    return paraMundo(c.x, c.y);
  }

  /** Inimigo sob o cursor; o mais à frente vence. */
  function inimigoNoCursor(papel: Ator['papel'] = 'monstro'): Ator | null {
    const c = cursorNaTela();
    let achado: Ator | null = null;
    for (const a of atores) {
      if (a.papel !== papel || a.proprio || a.vida <= 0) continue;
      const p = paraTela(a.x, a.y);
      if (Math.abs(c.x - p.x) > 20 * (a.criatura ? Math.max(1, alturaAtor(a) / 50) : 1) || c.y > p.y + 10 || c.y < p.y - alturaAtor(a) - 6) continue;
      if (!achado || a.x + a.y > achado.x + achado.y) achado = a;
    }
    return achado;
  }

  const npcNoCursor = () => {
    const c = cursorNaTela();
    return zona.npcs.find((n) => {
      const p = paraTela(n.x, n.y);
      return Math.abs(c.x - p.x) < 20 && c.y < p.y + 10 && c.y > p.y - 50;
    });
  };
  const itemNoCursor = () => {
    const c = cursorNaTela();
    return [...chao].reverse().find((i) => {
      const p = paraTela(i.x, i.y);
      return Math.abs(c.x - p.x) < 60 && c.y < p.y + 8 && c.y > p.y - 22;
    });
  };

  function irAte(d: NonNullable<typeof destino>) {
    destino = d;
    marcador = null;
    if (d.t === 'item') return rede.enviar({ t: 'mover', x: d.item.x, y: d.item.y });
    // Para ao lado do NPC, não em cima dele.
    const [dx, dy] = [foco.x - d.npc.x, foco.y - d.npc.y];
    const dist = Math.hypot(dx, dy);
    if (dist > 1.5) rede.enviar({ t: 'mover', x: d.npc.x + (dx / dist) * 1.4, y: d.npc.y + (dy / dist) * 1.4 });
  }

  /** Ao chegar perto, abre o NPC ou pega o item. */
  function conferirDestino(p: Ponto) {
    if (!destino) return;
    const lugar = destino.t === 'npc' ? destino.npc : destino.item;
    if (Math.hypot(lugar.x - p.x, lugar.y - p.y) > 2) return;
    if (destino.t === 'npc') {
      rede.enviar({ t: 'parar' });
      paineis.abrirNpc(destino.npc);
    } else rede.enviar({ t: 'pegar', id: destino.item.id });
    destino = null;
  }

  /** Tecla E: o item mais próximo; sem itens, o NPC mais próximo. */
  function interagir() {
    const perto = <T extends Ponto>(lista: T[], raio: number) => lista
      .map((o) => ({ o, d: Math.hypot(o.x - foco.x, o.y - foco.y) })).filter((o) => o.d < raio).sort((a, b) => a.d - b.d)[0]?.o;
    const item = perto(chao, 8);
    if (item) return irAte({ t: 'item', item });
    const npc = perto(zona.npcs, 6);
    if (npc) irAte({ t: 'npc', npc });
  }

  function agir(novoClique: boolean) {
    if (novoClique) {
      social.fecharMenu();
      destino = null;
      alvo = inimigoNoCursor()?.id ?? null;
      if (!alvo) {
        const item = itemNoCursor();
        const npc = npcNoCursor();
        const outro = inimigoNoCursor('jogador');
        if (item || npc || outro) {
          segurando = false;
          if (item) irAte({ t: 'item', item });
          else if (npc) irAte({ t: 'npc', npc });
          else social.abrirMenu(outro!.nome, mouse.x, mouse.y);
          return;
        }
      }
    }
    if (alvo) {
      if (entidades.has(alvo)) {
        marcador = null;
        if (novoClique) rede.enviar({ t: 'atacar', id: alvo });
        return;
      }
      // O alvo caiu com o botão pressionado: passa para o próximo sob o cursor.
      alvo = inimigoNoCursor()?.id ?? null;
      if (alvo) rede.enviar({ t: 'atacar', id: alvo });
      return;
    }
    const ponto = cursorNoMundo();
    marcador = ponto;
    rede.enviar({ t: 'mover', x: ponto.x, y: ponto.y });
  }

  function usar(i: number) {
    if (!eu || hud.emRecarga(i, performance.now())) return;
    // O alvo sob o cursor tem prioridade sobre o ponto do chão.
    const p = inimigoNoCursor() ?? cursorNoMundo();
    if (CLASSES[eu.classe].habilidades[i]!.dano > 0) marcador = null;
    rede.enviar({ t: 'habilidade', i, x: p.x, y: p.y });
  }

  canvas.onpointerdown = (ev) => {
    if (ev.button !== 0) return;
    // Clicar no mundo tira o foco do chat.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    mouse = { x: ev.clientX, y: ev.clientY };
    segurando = true;
    canvas.setPointerCapture(ev.pointerId);
    agir(true);
  };
  canvas.onpointermove = (ev) => (mouse = { x: ev.clientX, y: ev.clientY });
  canvas.onpointerup = canvas.onpointercancel = () => (segurando = false);
  canvas.oncontextmenu = (ev) => ev.preventDefault();
  // Segurar o botão continua andando na direção do cursor ou atacando.
  const repetidor = window.setInterval(() => segurando && agir(false), 150);

  let ultimaTecla = 0;
  const aoTeclar = (ev: KeyboardEvent) => {
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement) {
      if (ev.key === 'Escape') ev.target.blur();
      return;
    }
    // Tecla presa repete, mas em ritmo que o servidor aceita.
    const agora = performance.now();
    if (ev.repeat && agora - ultimaTecla < 200) return;
    ultimaTecla = agora;
    if (/^(Digit|Numpad)[1-6]$/.test(ev.code)) usar(Number(ev.code.at(-1)) - 1);
    else if (ev.code === 'KeyQ') rede.enviar({ t: 'pocao' });
    else if (ev.code === 'KeyE') interagir();
    else if (ev.repeat) return;
    else if (ev.code === 'KeyR') rede.enviar({ t: 'retornar' });
    else if (ev.code === 'KeyI') paineis.alternar('inventario');
    else if (ev.code === 'KeyC') paineis.alternar('personagem');
    else if (ev.code === 'KeyK') paineis.alternar('passivas');
    else if (ev.code === 'KeyJ') paineis.alternar('missoes');
    else if (ev.code === 'Enter' && !(ev.target instanceof HTMLButtonElement)) social.focar();
    else if (ev.code === 'Escape') {
      social.fecharMenu();
      paineis.fecharTudo();
    }
    else return;
    ev.preventDefault();
  };
  window.addEventListener('keydown', aoTeclar);

  const redimensionar = () => {
    const escala = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * escala);
    canvas.height = Math.round(canvas.clientHeight * escala);
  };
  window.addEventListener('resize', redimensionar);
  redimensionar();

  // ---------- Desenho ----------

  function quadro() {
    if (!ativo) return;
    const agora = performance.now();
    const tempo = agora + desvio - ATRASO_INTERPOLACAO_MS;
    atores = [...entidades.values()].map((e) => {
      const { x, y } = posicaoEm(e.amostras, tempo);
      return { ...e.info, x, y, proprio: e.info.id === personagemId, andando: e.andando };
    });
    const proprio = atores.find((a) => a.proprio);
    if (proprio) {
      foco = { x: proprio.x, y: proprio.y };
      conferirDestino(proprio);
      const aberto = paineis.npcAberto();
      if (aberto && Math.hypot(aberto.x - proprio.x, aberto.y - proprio.y) > 4) paineis.fecharLado();
      if (marcador && Math.hypot(marcador.x - proprio.x, marcador.y - proprio.y) < 0.2) marcador = null;
    }
    const destaque = inimigoNoCursor()?.id ?? alvo;
    canvas.style.cursor = destaque ? 'crosshair' : npcNoCursor() || itemNoCursor() ? 'pointer' : 'default';
    desenharCena(ctx, { zona, atores, chao, foco, marcador, destaque, efeitos, agora });
    desenharMinimapa(ctxMinimapa, zona, atores);
    hud.quadro(agora);
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);

  function sair(depois: () => void) {
    ativo = false;
    clearInterval(repetidor);
    window.removeEventListener('resize', redimensionar);
    window.removeEventListener('keydown', aoTeclar);
    esconderDica();
    rede.fechar();
    depois();
  }
}
