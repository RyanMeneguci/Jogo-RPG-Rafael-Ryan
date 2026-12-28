import { tiroLivre } from '@jogo/shared';
import type { Arena } from './arena';
import { Criatura, type Combatente } from './entidades';

const VISAO = 6.5;
/** Distância máxima da casa antes de desistir da perseguição. */
const COLEIRA = 16;

const valido = (arena: Arena, alvo: Combatente | null): alvo is Combatente =>
  !!alvo && alvo.vivo && !alvo.tem('furtivo') &&
  (arena.jogadores.has(alvo as never) || arena.criaturas.has(alvo as never));

function procurar(arena: Arena, c: Criatura, centro: { x: number; y: number }, raio: number): Combatente | null {
  let melhor: Combatente | null = null;
  let menor = Infinity;
  for (const o of arena.inimigosDe(c)) {
    if (o.tem('furtivo') || Math.hypot(o.x - centro.x, o.y - centro.y) > raio) continue;
    const d = c.distancia(o);
    if (d < menor && tiroLivre(arena.zona, c, o)) {
      menor = d;
      melhor = o;
    }
  }
  return melhor;
}

/** Uma decisão por tick: atacar, perseguir, voltar ou vagar. */
export function pensar(arena: Arena, c: Criatura): void {
  if (!valido(arena, c.alvo)) c.alvo = null;
  if (c.dono) return pensarAliado(arena, c, c.dono);

  if (c.alvo && c.distancia(c.casa) > COLEIRA) {
    c.alvo = null;
    c.caminho = [];
    c.proximoCaminho = 0;
    // Só volta a procurar briga depois de se afastar do limite.
    c.combateAte = 0;
    arena.seguir(c, c.casa);
    return;
  }
  if (!c.alvo && c.distancia(c.casa) < COLEIRA - 6) c.alvo = procurar(arena, c, c, VISAO);
  if (c.alvo) return lutar(arena, c, c.alvo);

  if (c.distancia(c.casa) > 2.5) arena.seguir(c, c.casa);
  else {
    // Em casa: recupera a vida e passeia de vez em quando.
    if (arena.agora >= c.combateAte) c.vida = Math.min(c.vidaMax, c.vida + c.vidaMax * 0.01);
    if (!c.caminho.length && Math.random() < 0.006) c.caminho = [arena.pontoLivrePerto(c.casa, 1.5)];
  }
}

function pensarAliado(arena: Arena, c: Criatura, dono: Combatente): void {
  const longe = c.distancia(dono);
  if (longe > 14) {
    Object.assign(c, arena.pontoLivrePerto(dono, 1.5), { alvo: null, caminho: [] });
    return;
  }
  if (c.alvo && c.alvo.distancia(dono) > 10) c.alvo = null;
  c.alvo ??= procurar(arena, c, dono, 8);
  if (c.alvo) return lutar(arena, c, c.alvo);
  if (longe > 2.5) arena.seguir(c, dono);
}

/** Golpes especiais dos chefes, em rodízio. Abaixo de 30% da vida eles se apressam. */
function golpeEspecial(arena: Arena, c: Criatura, alvo: Combatente): void {
  const golpe = { fonte: c, poder: c.poder(), dano: 1.8, tipo: c.tipo.tipo, efeitos: [] };
  switch (c.especiais++ % 3) {
    case 0:
      // Impacto anunciado sob o alvo: dá para sair andando.
      arena.criarArea(golpe, alvo, 2.6, 1.1, 0);
      break;
    case 1:
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        arena.atirar({ ...golpe, dano: 0.9 }, c, { x: c.x + Math.cos(a), y: c.y + Math.sin(a) }, { velocidade: 6, alcance: 9 });
      }
      break;
    case 2: {
      const vivos = [...arena.criaturas].filter((o) => o.capangaDe === c).length;
      for (let k = vivos; k < 3; k++) {
        const o = new Criatura(c.tipo.chefe!.capanga, c.nivel, arena.pontoLivrePerto(c, 2.5));
        o.capangaDe = c;
        o.alvo = alvo;
        arena.criaturas.add(o);
      }
    }
  }
}

function lutar(arena: Arena, c: Criatura, alvo: Combatente): void {
  if (c.tipo.chefe && arena.agora >= c.proximoEspecial && c.distancia(alvo) < 9) {
    // O primeiro especial espera um pouco, para o jogador se situar.
    if (c.proximoEspecial) golpeEspecial(arena, c, alvo);
    c.proximoEspecial = arena.agora + (c.vida < c.vidaMax * 0.3 ? 3 : 5);
  }
  if (!arena.noAlcance(c, alvo, c.ataque.alcance)) return arena.seguir(c, alvo);
  c.caminho = [];
  if (arena.agora >= c.proximoAtaque) arena.ataqueBasico(c, alvo);
}
