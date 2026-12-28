import { barraTiro, bloqueado, type Zona } from './zonas';

export interface Ponto {
  x: number;
  y: number;
}

/** Meia largura do corpo do personagem, em tiles. */
const RAIO = 0.25;

/** O corpo cabe nesta posição sem encostar em tile bloqueado? */
export function posicaoLivre(zona: Zona, x: number, y: number): boolean {
  for (const dx of [-RAIO, RAIO])
    for (const dy of [-RAIO, RAIO])
      if (bloqueado(zona, Math.round(x + dx), Math.round(y + dy))) return false;
  return true;
}

/** Há linha reta livre entre os dois pontos? */
export function linhaLivre(zona: Zona, a: Ponto, b: Ponto): boolean {
  const passos = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.1);
  for (let k = 1; k <= passos; k++) {
    const f = k / passos;
    if (!posicaoLivre(zona, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)) return false;
  }
  return true;
}

/** Um tiro chega de `a` até `b` sem bater em obstáculo? */
export function tiroLivre(zona: Zona, a: Ponto, b: Ponto): boolean {
  const passos = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.2);
  for (let k = 1; k <= passos; k++) {
    const f = k / passos;
    if (barraTiro(zona, Math.round(a.x + (b.x - a.x) * f), Math.round(a.y + (b.y - a.y) * f))) return false;
  }
  return true;
}

const VIZINHOS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;

/**
 * A* em 8 direções. Devolve os pontos a percorrer (sem a origem).
 * Destino inalcançável: vai até o tile alcançável mais próximo dele.
 */
export function acharCaminho(zona: Zona, origem: Ponto, destino: Ponto, limite = 4000): Ponto[] {
  if (linhaLivre(zona, origem, destino)) return [{ x: destino.x, y: destino.y }];

  const L = zona.largura;
  const inicio = { i: Math.round(origem.x), j: Math.round(origem.y) };
  const alvo = { i: Math.round(destino.x), j: Math.round(destino.y) };
  const chaveInicio = inicio.j * L + inicio.i;
  const distancia = (i: number, j: number) => {
    const dx = Math.abs(i - alvo.i);
    const dy = Math.abs(j - alvo.j);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };

  // Lista aberta linear: o mapa é pequeno e isso mantém o código simples.
  const abertos = new Map<number, number>([[chaveInicio, distancia(inicio.i, inicio.j)]]);
  const custo = new Map<number, number>([[chaveInicio, 0]]);
  const pai = new Map<number, number>();
  let melhor = chaveInicio;
  let melhorDistancia = distancia(inicio.i, inicio.j);

  for (let n = 0; n < limite && abertos.size > 0; n++) {
    let atual = -1;
    let menor = Infinity;
    for (const [chave, f] of abertos)
      if (f < menor) {
        menor = f;
        atual = chave;
      }
    abertos.delete(atual);
    const i = atual % L;
    const j = Math.floor(atual / L);
    const d = distancia(i, j);
    if (d < melhorDistancia) {
      melhorDistancia = d;
      melhor = atual;
    }
    if (d === 0) break;

    for (const [di, dj] of VIZINHOS) {
      const ni = i + di;
      const nj = j + dj;
      if (bloqueado(zona, ni, nj)) continue;
      // Não corta quina de parede na diagonal
      if (di && dj && (bloqueado(zona, i + di, j) || bloqueado(zona, i, j + dj))) continue;
      const chave = nj * L + ni;
      const g = custo.get(atual)! + (di && dj ? 1.414 : 1);
      if (g < (custo.get(chave) ?? Infinity)) {
        custo.set(chave, g);
        pai.set(chave, atual);
        abertos.set(chave, g + distancia(ni, nj));
      }
    }
  }

  const trilha: Ponto[] = [];
  for (let c: number | undefined = melhor; c !== undefined; c = pai.get(c))
    trilha.unshift({ x: c % L, y: Math.floor(c / L) });

  // Chegou ao tile pedido e o ponto exato é livre: termina exatamente nele.
  if (melhorDistancia === 0 && posicaoLivre(zona, destino.x, destino.y))
    trilha.push({ x: destino.x, y: destino.y });

  // Suaviza: pula pontos intermediários quando há linha reta livre.
  const suave: Ponto[] = [];
  let de = origem;
  for (let k = 0; k < trilha.length; ) {
    let ate = trilha.length - 1;
    while (ate > k && !linhaLivre(zona, de, trilha[ate]!)) ate--;
    de = trilha[ate]!;
    suave.push(de);
    k = ate + 1;
  }
  return suave;
}
