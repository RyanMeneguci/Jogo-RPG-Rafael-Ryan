/** Animações de combate: projéteis, áreas, golpes e números flutuantes. */
import { TILE_LARGURA, type Evento, type TipoDano } from '@jogo/shared';
import { COR_DANO, rotulo, type Ctx } from './desenho';
import { paraTela } from './iso';

interface Animacao {
  inicio: number;
  /** Milissegundos. */
  dur: number;
  noChao: boolean;
  desenhar(ctx: Ctx, f: number): void;
}

type Posicao = (id: string) => { x: number; y: number } | null;

/** Raio de um círculo do mundo visto em perspectiva isométrica. */
const RAIO_TELA = (TILE_LARGURA / 2) * Math.SQRT2;

export class Efeitos {
  private animacoes: Animacao[] = [];
  private projeteis = new Map<number, Animacao>();
  readonly cadaveres = new Map<string, { x: number; y: number; ate: number }>();

  /** `posicao` informa onde uma entidade está sendo desenhada agora. */
  constructor(private readonly posicao: Posicao) {}

  limpar(): void {
    this.animacoes = [];
    this.projeteis.clear();
    this.cadaveres.clear();
  }

  receber(ev: Evento, meuId: string, agora: number): void {
    switch (ev.e) {
      case 'dano': {
        const sofri = ev.id === meuId;
        const cor = sofri ? '#ff5a4a' : COR_DANO[ev.tipo];
        this.flutuar(ev.id, ev.critico ? `${ev.v}!` : String(ev.v), cor, agora, ev.critico ? 20 : 14);
        break;
      }
      case 'cura':
        this.flutuar(ev.id, `+${ev.v}`, '#5fe08a', agora);
        break;
      case 'texto':
        this.flutuar(ev.id, { esquiva: 'Esquivou', bloqueio: 'Bloqueou', imune: 'Imune' }[ev.v], '#cfd6dd', agora, 12);
        break;
      case 'morte':
        this.cadaveres.set(ev.id, { x: ev.x, y: ev.y, ate: agora + 12_000 });
        break;
      case 'nivel': {
        const p = this.posicao(ev.id);
        if (!p) break;
        this.flutuar(ev.id, `Nível ${ev.v}!`, '#ffe28a', agora, 22);
        this.area({ e: 'area', x: p.x, y: p.y, raio: 1.6, tipo: 'sagrado', dur: 0.45, aviso: false }, agora);
        break;
      }
      case 'cadaver':
        this.cadaveres.delete(ev.id);
        break;
      case 'golpe':
        this.golpe(ev.id, ev.alvo, ev.tipo, agora);
        break;
      case 'projetil': {
        const cor = COR_DANO[ev.tipo];
        const dur = (ev.alcance / ev.vel) * 1000;
        this.projeteis.set(ev.pid, {
          inicio: agora, dur, noChao: false,
          desenhar(ctx, f) {
            const p = paraTela(ev.x + ev.dx * ev.alcance * f, ev.y + ev.dy * ev.alcance * f);
            const dir = paraTela(ev.dx, ev.dy);
            const d = Math.hypot(dir.x, dir.y) || 1;
            ctx.strokeStyle = cor;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - 18);
            ctx.lineTo(p.x - (dir.x / d) * 16, p.y - 18 - (dir.y / d) * 16);
            ctx.stroke();
          },
        });
        break;
      }
      case 'fim':
        this.projeteis.delete(ev.pid);
        break;
      case 'area':
        this.area(ev, agora);
        break;
      case 'linha':
        this.faixa(ev, agora);
        break;
      case 'cone':
        this.cone(ev, agora);
        break;
    }
  }

  desenhar(ctx: Ctx, agora: number, noChao: boolean): void {
    const vivas = (a: Animacao) => agora - a.inicio < a.dur;
    this.animacoes = this.animacoes.filter(vivas);
    for (const [pid, p] of this.projeteis) if (!vivas(p)) this.projeteis.delete(pid);
    for (const a of [...this.animacoes, ...this.projeteis.values()]) {
      if (a.noChao !== noChao) continue;
      ctx.save();
      a.desenhar(ctx, (agora - a.inicio) / a.dur);
      ctx.restore();
    }
  }

  private flutuar(id: string, texto: string, cor: string, inicio: number, tamanho = 14): void {
    const p = this.posicao(id);
    if (!p) return;
    // Deslocamento lateral para números simultâneos não se cobrirem.
    const lado = (Math.random() - 0.5) * 30;
    this.animacoes.push({
      inicio, dur: 900, noChao: false,
      desenhar(ctx, f) {
        const t = paraTela(p.x, p.y);
        ctx.globalAlpha = 1 - f * f;
        rotulo(ctx, texto, t.x + lado, t.y - 48 - f * 30, cor, tamanho);
      },
    });
  }

  private golpe(id: string, alvo: string, tipo: TipoDano, inicio: number): void {
    const a = this.posicao(id);
    const b = this.posicao(alvo);
    if (!a || !b) return;
    // Longe: feixe até o alvo. Perto: arco de corte.
    if (Math.hypot(b.x - a.x, b.y - a.y) > 2.5) {
      this.faixa({ x: a.x, y: a.y, x2: b.x, y2: b.y, largura: 0.12, tipo }, inicio);
      return;
    }
    this.animacoes.push({
      inicio, dur: 180, noChao: false,
      desenhar(ctx, f) {
        const t = paraTela(b.x, b.y);
        ctx.globalAlpha = 1 - f;
        ctx.strokeStyle = COR_DANO[tipo];
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(t.x, t.y - 18, 16, -2 + f * 2, -0.4 + f * 2);
        ctx.stroke();
      },
    });
  }

  private area(ev: Extract<Evento, { e: 'area' }>, inicio: number): void {
    this.animacoes.push({
      inicio, dur: ev.dur * 1000, noChao: true,
      desenhar(ctx, f) {
        const t = paraTela(ev.x, ev.y);
        const r = ev.raio * RAIO_TELA;
        ctx.fillStyle = ctx.strokeStyle = COR_DANO[ev.tipo];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(t.x, t.y, r, r / 2, 0, 0, Math.PI * 2);
        // Explosões curtas somem; avisos e áreas persistentes ficam estáveis.
        ctx.globalAlpha = ev.dur < 0.5 && !ev.aviso ? 0.55 * (1 - f) : 0.14;
        ctx.fill();
        ctx.globalAlpha = ev.dur < 0.5 ? 1 - f : 0.6;
        ctx.stroke();
      },
    });
  }

  private faixa(
    ev: { x: number; y: number; x2: number; y2: number; largura: number; tipo: TipoDano }, inicio: number,
  ): void {
    this.animacoes.push({
      inicio, dur: 260, noChao: ev.largura > 0.5,
      desenhar(ctx, f) {
        const d = Math.hypot(ev.x2 - ev.x, ev.y2 - ev.y) || 1;
        const nx = (-(ev.y2 - ev.y) / d) * (ev.largura / 2);
        const ny = ((ev.x2 - ev.x) / d) * (ev.largura / 2);
        const altura = ev.largura > 0.5 ? 0 : 18;
        ctx.globalAlpha = 0.8 * (1 - f);
        ctx.fillStyle = COR_DANO[ev.tipo];
        ctx.beginPath();
        for (const [x, y] of [
          [ev.x + nx, ev.y + ny], [ev.x2 + nx, ev.y2 + ny], [ev.x2 - nx, ev.y2 - ny], [ev.x - nx, ev.y - ny],
        ] as const) {
          const t = paraTela(x, y);
          ctx.lineTo(t.x, t.y - altura);
        }
        ctx.fill();
      },
    });
  }

  private cone(ev: Extract<Evento, { e: 'cone' }>, inicio: number): void {
    this.animacoes.push({
      inicio, dur: 220, noChao: true,
      desenhar(ctx, f) {
        const centro = Math.atan2(ev.dy, ev.dx);
        const meio = ((ev.graus / 2) * Math.PI) / 180;
        const o = paraTela(ev.x, ev.y);
        ctx.globalAlpha = 0.6 * (1 - f);
        ctx.fillStyle = COR_DANO[ev.tipo];
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        for (let k = 0; k <= 10; k++) {
          const a = centro - meio + (meio * 2 * k) / 10;
          const t = paraTela(ev.x + Math.cos(a) * ev.alcance, ev.y + Math.sin(a) * ev.alcance);
          ctx.lineTo(t.x, t.y);
        }
        ctx.fill();
      },
    });
  }
}
