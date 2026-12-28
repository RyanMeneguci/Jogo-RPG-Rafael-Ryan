import { CRIATURAS, ehMasmorra, tileEm, type Entidade, type ItemChao, type Zona } from '@jogo/shared';
import {
  OBSTACULOS, barraVida, desenharCriatura, desenharNpc, desenharPersonagem, desenharPortal, desenharSaque, desenharStatus, rotulo,
} from './desenho';
import { copiarChao, copiarObstaculo } from './cache';
import type { Efeitos } from './efeitos';
import { paraTela } from './iso';

/** Entidade pronta para desenhar, com a posição já interpolada. */
export interface Ator extends Entidade {
  proprio: boolean;
  andando: boolean;
}

export interface Cena {
  zona: Zona;
  atores: Ator[];
  chao: ItemChao[];
  foco: { x: number; y: number };
  marcador: { x: number; y: number } | null;
  /** Inimigo sob o cursor. */
  destaque: string | null;
  efeitos: Efeitos;
  agora: number;
}

/** Altura do topo do desenho, em pixels, para posicionar nome e barra. */
export const alturaAtor = (a: Entidade) => (a.criatura ? 42 * CRIATURAS[a.criatura].tamanho : 44);

const COR_NOME = { jogador: '#e8e4da', monstro: '#ff9a86', aliado: '#8fe0b0' };

/** Desenha a zona com a câmera centrada em `foco`. */
export function desenharCena(ctx: CanvasRenderingContext2D, c: Cena) {
  const { zona, atores, foco, marcador, agora } = c;
  const escala = window.devicePixelRatio || 1;
  const largura = ctx.canvas.width / escala;
  const altura = ctx.canvas.height / escala;
  const camera = paraTela(foco.x, foco.y);
  const dx = Math.round(largura / 2 - camera.x);
  const dy = Math.round(altura / 2 - camera.y);
  const visivel = (px: number, py: number) =>
    px + dx > -64 && px + dx < largura + 64 && py + dy > -32 && py + dy < altura + 80;

  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.fillStyle = '#0c0a0d';
  ctx.fillRect(0, 0, largura, altura);
  // Daqui em diante tudo usa a coordenada de paraTela, sem somar a câmera.
  ctx.translate(dx, dy);

  // 1ª passada: chão. Depois, objetos e atores ordenados por profundidade.
  copiarChao(ctx, zona, -dx, -dy, largura, altura);
  const objetos: { profundidade: number; desenhar: () => void }[] = [];
  for (let j = 0; j < zona.altura; j++) {
    for (let i = 0; i < zona.largura; i++) {
      const p = paraTela(i, j);
      if (!visivel(p.x, p.y)) continue;
      const tile = tileEm(zona, i, j);
      if (OBSTACULOS[tile]) {
        objetos.push({ profundidade: i + j, desenhar: () => copiarObstaculo(ctx, tile, p.x, p.y, escala) });
      }
    }
  }

  for (const [id, corpo] of c.efeitos.cadaveres) {
    if (agora > corpo.ate) {
      c.efeitos.cadaveres.delete(id);
      continue;
    }
    const p = paraTela(corpo.x, corpo.y);
    ctx.fillStyle = '#4a1c1c';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 15, 6, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a7f74';
    ctx.fillRect(p.x - 9, p.y - 4, 17, 4);
  }

  c.efeitos.desenhar(ctx, agora, true);

  if (marcador) {
    const p = paraTela(marcador.x, marcador.y);
    ctx.strokeStyle = 'rgba(255,226,138,.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 10, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const portal of zona.portais) {
    const p = paraTela(portal.x, portal.y);
    objetos.push({
      profundidade: portal.x + portal.y,
      desenhar: () => desenharPortal(ctx, p.x, p.y, portal.nome, agora),
    });
  }

  for (const npc of zona.npcs) {
    const p = paraTela(npc.x, npc.y);
    objetos.push({ profundidade: npc.x + npc.y, desenhar: () => desenharNpc(ctx, p.x, p.y, npc, agora) });
  }

  const rotulos: (() => void)[] = [];
  for (const a of atores) {
    if (a.vida <= 0) continue;
    const p = paraTela(a.x, a.y);
    const passo = a.andando ? agora / 90 : 0;
    objetos.push({
      profundidade: a.x + a.y,
      desenhar: () => {
        if (a.elite) {
          ctx.fillStyle = 'rgba(255,170,40,.3)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 24, 12, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        if (a.id === c.destaque) {
          ctx.strokeStyle = '#ff6a4a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, 18, 9, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (a.criatura) desenharCriatura(ctx, p.x, p.y, a.criatura, passo);
        else if (a.classe) desenharPersonagem(ctx, p.x, p.y, a.classe, a.status, passo);
      },
    });
    // Nomes e barras ficam por cima de tudo.
    rotulos.push(() => {
      const topo = p.y - alturaAtor(a);
      desenharStatus(ctx, p.x, p.y, topo - 22, a.status, agora);
      const ferido = a.vida < a.vidaMax;
      const chefe = !!a.criatura && !!CRIATURAS[a.criatura].chefe;
      if (ferido || chefe || a.id === c.destaque) {
        barraVida(ctx, p.x, topo - 8, a.vida / a.vidaMax, a.papel === 'monstro' ? '#d23c30' : '#4fbf5a');
      }
      if (a.papel === 'jogador' || a.elite || chefe || a.id === c.destaque) {
        const nome = a.papel === 'monstro' ? `${a.nome} · nível ${a.nivel}` : a.nome;
        rotulo(ctx, nome, p.x, topo - 12, a.proprio ? '#ffe28a' : a.elite || chefe ? '#ffb14a' : COR_NOME[a.papel]);
      }
    });
  }
  objetos.sort((a, b) => a.profundidade - b.profundidade);
  for (const o of objetos) o.desenhar();
  escurecer(ctx, zona, largura, altura, dx, dy);
  for (const s of c.chao) {
    const p = paraTela(s.x, s.y);
    desenharSaque(ctx, p.x, p.y, s.item, agora);
  }
  for (const r of rotulos) r();
  c.efeitos.desenhar(ctx, agora, false);
}

/** Luz do ambiente: a masmorra só mostra bem o que está perto; ao ar livre é uma vinheta leve. */
function escurecer(ctx: CanvasRenderingContext2D, zona: Zona, largura: number, altura: number, dx: number, dy: number) {
  const [inicio, forca] = ehMasmorra(zona.id) ? [0.15, 0.85] : zona.segura ? [0.55, 0.3] : [0.4, 0.5];
  const raio = Math.hypot(largura, altura) / 2;
  ctx.save();
  ctx.translate(-dx, -dy);
  const g = ctx.createRadialGradient(largura / 2, altura / 2, raio * inicio, largura / 2, altura / 2, raio);
  g.addColorStop(0, 'rgba(6,4,10,0)');
  g.addColorStop(1, `rgba(6,4,10,${forca})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, largura, altura);
  ctx.restore();
}
