import { tileEm, type IdClasse, type Zona } from '@jogo/shared';
import { desenharArvore, desenharChao, desenharParede, desenharPersonagem } from './desenho';
import { paraTela } from './iso';

export interface Ator {
  x: number;
  y: number;
  nome: string;
  classe: IdClasse;
  proprio: boolean;
  andando: boolean;
}

/** Desenha a zona com a câmera centrada em `foco`. */
export function desenharCena(
  ctx: CanvasRenderingContext2D, zona: Zona, atores: Ator[], foco: { x: number; y: number },
  marcador: { x: number; y: number } | null, agora: number,
) {
  const { width, height } = ctx.canvas;
  const escala = window.devicePixelRatio || 1;
  const largura = width / escala;
  const altura = height / escala;
  const camera = paraTela(foco.x, foco.y);
  const dx = Math.round(largura / 2 - camera.x);
  const dy = Math.round(altura / 2 - camera.y);
  const visivel = (px: number, py: number) => px > -64 && px < largura + 64 && py > -32 && py < altura + 80;

  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.fillStyle = '#0c0a0d';
  ctx.fillRect(0, 0, largura, altura);

  // 1ª passada: chão. Depois, objetos e atores ordenados por profundidade.
  const objetos: { profundidade: number; desenhar: () => void }[] = [];
  for (let j = 0; j < zona.altura; j++) {
    for (let i = 0; i < zona.largura; i++) {
      const p = paraTela(i, j);
      const px = p.x + dx;
      const py = p.y + dy;
      if (!visivel(px, py)) continue;
      const tile = tileEm(zona, i, j);
      desenharChao(ctx, tile, px, py, i, j);
      if (tile === 'parede') objetos.push({ profundidade: i + j, desenhar: () => desenharParede(ctx, px, py) });
      if (tile === 'arvore') objetos.push({ profundidade: i + j, desenhar: () => desenharArvore(ctx, px, py) });
    }
  }

  if (marcador) {
    const p = paraTela(marcador.x, marcador.y);
    ctx.strokeStyle = 'rgba(255,226,138,.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(p.x + dx, p.y + dy, 10, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const a of atores) {
    const p = paraTela(a.x, a.y);
    objetos.push({
      profundidade: a.x + a.y,
      desenhar: () =>
        desenharPersonagem(ctx, p.x + dx, p.y + dy, a.classe, a.nome, a.proprio, a.andando ? agora / 90 : 0),
    });
  }
  objetos.sort((a, b) => a.profundidade - b.profundidade);
  for (const o of objetos) o.desenhar();
}
