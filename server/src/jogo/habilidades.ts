import {
  CURA_POCAO, FORMAS, RECARGA_GLOBAL, RECARGA_POCAO, type Forma, type Ponto,
} from '@jogo/shared';
import { Arena, type Golpe } from './arena';
import { Criatura, type Combatente, type Jogador } from './entidades';

const avisar = (j: Jogador, msg: string) => j.avisar(msg);

/** Limita o ponto pedido ao alcance da habilidade. */
function limitar(j: Jogador, p: Ponto, alcance: number): Ponto {
  const d = j.distancia(p);
  if (d <= alcance) return { x: p.x, y: p.y };
  return { x: j.x + ((p.x - j.x) / d) * alcance, y: j.y + ((p.y - j.y) / d) * alcance };
}

function maisProximo<T extends Ponto>(lista: T[], p: Ponto, raio: number): T | null {
  let melhor: T | null = null;
  let menor = raio;
  for (const c of lista) {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d <= menor) {
      menor = d;
      melhor = c;
    }
  }
  return melhor;
}

/**
 * Valida e executa uma habilidade. O cliente só informa o índice e o ponto mirado;
 * custo, recarga, alcance e alvo são decididos aqui.
 */
export function usarHabilidade(arena: Arena, j: Jogador, i: number, mira: Ponto, alvoFixo?: Criatura): void {
  const h = j.classe.habilidades[i];
  const forma = FORMAS[j.classe.id][i];
  if (!h || !forma || !j.vivo || j.incapaz) return;
  if (arena.zona.segura) return avisar(j, 'A cidade é uma zona segura');
  if (arena.agora < j.recargas[i]! || arena.agora < j.proximaHabilidade) return;
  if (j.recurso < h.custo) return avisar(j, `${j.classe.recurso.nome} insuficiente`);

  // Habilidades de alvo único: escolhe o inimigo e, se estiver longe, vai até ele.
  let alvo: Criatura | null = null;
  if (forma.t === 'alvo' || forma.t === 'atras' || forma.t === 'corrente') {
    const inimigos = arena.inimigosDe(j) as Criatura[];
    alvo = alvoFixo ?? maisProximo(inimigos, mira, 1.5) ?? maisProximo(inimigos, j, forma.alcance);
    if (!alvo) return avisar(j, 'Nenhum alvo');
    if (!arena.noAlcance(j, alvo, forma.alcance)) {
      j.intencao = { t: 'habilidade', i, alvo };
      return;
    }
  }
  let cadaver: Arena['cadaveres'][number] | null = null;
  if (forma.t === 'cadaver') {
    const perto = arena.cadaveres.filter((c) => j.distancia(c) <= forma.alcance);
    cadaver = maisProximo(perto, mira, 3) ?? maisProximo(perto, j, forma.alcance);
    if (!cadaver) return avisar(j, 'Nenhum cadáver próximo');
  }

  j.recurso -= h.custo;
  j.proximaHabilidade = arena.agora + RECARGA_GLOBAL;
  if (h.recarga && !(j.ficha.poderes.has('eco') && Math.random() < 0.12)) {
    const s = h.recarga * j.ficha.recarga;
    j.recargas[i] = arena.agora + s;
    j.conexao.enviar({ t: 'recarga', i, s });
  }

  const { bons, maus } = Arena.separarEfeitos(h.efeitos);
  // Só ações ofensivas revelam quem está furtivo.
  const ofensiva = h.dano > 0 || maus.length > 0;
  const poder = ofensiva ? arena.poderDaAcao(j) : j.poder();
  const golpe: Golpe = { fonte: j, poder, dano: h.dano, tipo: h.tipo, efeitos: maus };
  if (forma.t !== 'grupo') for (const e of bons) arena.aplicar(j, e, j, poder);
  // Um deslocamento não cancela a caminhada de quem só ativou um buff.
  if (forma.t !== 'pessoal' && forma.t !== 'grupo') j.caminho = [];

  executar(arena, j, forma, golpe, mira, alvo, cadaver);
  if (forma.t === 'grupo') {
    for (const c of arena.todos())
      if (c.equipe === j.equipe && c.vivo && j.distancia(c) <= forma.raio) for (const e of bons) arena.aplicar(c, e, j, poder);
    arena.evento({ e: 'area', x: j.x, y: j.y, raio: 3, tipo: 'sagrado', dur: 0.4, aviso: true }, j);
  }
}

function executar(
  arena: Arena, j: Jogador, f: Forma, golpe: Golpe, mira: Ponto,
  alvo: Criatura | null, cadaver: Arena['cadaveres'][number] | null,
): void {
  // Direção da mira (padrão: para a frente se o cursor estiver sobre o personagem).
  const d = j.distancia(mira) || 1;
  const dir = j.distancia(mira) > 0.01 ? { x: (mira.x - j.x) / d, y: (mira.y - j.y) / d } : { x: 1, y: 0 };
  const inimigos = () => arena.inimigosDe(j);

  switch (f.t) {
    case 'alvo':
      arena.evento({ e: 'golpe', id: j.id, alvo: alvo!.id, tipo: golpe.tipo }, j);
      arena.ferir(golpe, alvo!);
      break;

    case 'atras': {
      const a = alvo!;
      const ux = (a.x - j.x) / (j.distancia(a) || 1);
      const uy = (a.y - j.y) / (j.distancia(a) || 1);
      arena.deslocar(j, { x: a.x + ux * 0.9, y: a.y + uy * 0.9 }, f.alcance + 1);
      arena.evento({ e: 'golpe', id: j.id, alvo: a.id, tipo: golpe.tipo }, j);
      arena.ferir(golpe, a);
      break;
    }

    case 'corrente': {
      let de: Ponto = j;
      let atual: Combatente | null = alvo;
      const usados = new Set<Combatente>();
      for (let k = 0; k <= f.saltos && atual; k++) {
        arena.evento({ e: 'linha', x: de.x, y: de.y, x2: atual.x, y2: atual.y, largura: 0.15, tipo: golpe.tipo }, atual);
        usados.add(atual);
        de = { x: atual.x, y: atual.y };
        // Cada salto perde 15% da força.
        arena.ferir({ ...golpe, dano: golpe.dano * Math.pow(0.85, k) }, atual);
        atual = maisProximo(inimigos().filter((c) => !usados.has(c)), de, 4);
      }
      break;
    }

    case 'projetil':
      arena.atirar(golpe, j, { x: j.x + dir.x, y: j.y + dir.y }, f);
      break;

    case 'cone': {
      arena.evento({ e: 'cone', x: j.x, y: j.y, dx: dir.x, dy: dir.y, alcance: f.alcance, graus: f.graus, tipo: golpe.tipo }, j);
      const minimo = Math.cos(((f.graus / 2) * Math.PI) / 180);
      for (const c of inimigos()) {
        const dc = j.distancia(c);
        if (!arena.noAlcance(j, c, f.alcance + 0.3)) continue;
        // Colado no personagem conta como atingido, qualquer que seja o ângulo.
        if (dc < 0.6 || ((c.x - j.x) * dir.x + (c.y - j.y) * dir.y) / dc >= minimo) arena.ferir(golpe, c);
      }
      break;
    }

    case 'linha': {
      const fim = { x: j.x + dir.x * f.alcance, y: j.y + dir.y * f.alcance };
      arena.evento({ e: 'linha', x: j.x, y: j.y, x2: fim.x, y2: fim.y, largura: f.largura, tipo: golpe.tipo }, j);
      for (const c of inimigos()) {
        const ao = (c.x - j.x) * dir.x + (c.y - j.y) * dir.y;
        const lado = Math.abs((c.x - j.x) * dir.y - (c.y - j.y) * dir.x);
        if (ao > -0.3 && ao <= f.alcance + 0.3 && lado <= f.largura / 2 + 0.3 && arena.noAlcance(j, c, f.alcance + 1)) {
          arena.ferir(golpe, c);
        }
      }
      break;
    }

    case 'area': {
      const centro = limitar(j, mira, f.alcance);
      if (f.atraso) {
        arena.criarArea(golpe, centro, f.raio, f.atraso, 0);
        break;
      }
      if (f.puxa) {
        for (const c of inimigos()) if (c.distancia(centro) <= f.raio + 1) arena.deslocar(c, centro, 1.5);
      }
      arena.explodir(golpe, centro, f.raio);
      break;
    }

    case 'zona':
      arena.criarArea(golpe, limitar(j, mira, f.alcance), f.raio, 0, f.duracao);
      break;

    case 'armadilha':
      arena.criarArea({ ...golpe, dano: golpe.dano * (1 + j.ficha.bonus.armadilha / 100) }, j, f.raio, 0.5, f.duracao, true);
      break;

    case 'salto':
      arena.deslocar(j, mira, f.alcance);
      if (f.raio) arena.explodir(golpe, j, f.raio);
      break;

    case 'invocar': {
      // Reinvocar substitui as criaturas anteriores do mesmo tipo.
      for (const c of arena.criaturas) if (c.dono === j && c.especie === f.criatura) arena.criaturas.delete(c);
      for (let k = 0; k < f.quantidade; k++) {
        const c = new Criatura(f.criatura, j.nivel, arena.pontoLivrePerto(j, 1.5), j);
        c.poderInvocacao = golpe.poder * golpe.dano * (1 + j.ficha.bonus.servos / 100);
        c.efeitosInvocacao = golpe.efeitos;
        c.expira = arena.agora + f.duracao;
        arena.criaturas.add(c);
      }
      break;
    }

    case 'cadaver': {
      const c = cadaver!;
      arena.cadaveres.splice(arena.cadaveres.indexOf(c), 1);
      arena.evento({ e: 'cadaver', id: c.id }, c);
      arena.explodir(golpe, c, f.raio);
      break;
    }

    case 'pessoal':
    case 'grupo':
      break;
  }
}

export function usarPocao(arena: Arena, j: Jogador): void {
  if (!j.vivo || arena.agora < j.recargas[6]!) return;
  if (j.vida >= j.vidaMax) return avisar(j, 'Sua vida já está cheia');
  j.recargas[6] = arena.agora + RECARGA_POCAO;
  j.conexao.enviar({ t: 'recarga', i: 6, s: RECARGA_POCAO });
  arena.curar(j, j.vidaMax * CURA_POCAO);
}
