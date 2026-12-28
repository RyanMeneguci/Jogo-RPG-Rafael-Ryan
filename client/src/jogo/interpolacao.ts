/** Guarda amostras recentes de uma entidade e devolve a posição num instante do passado. */
export interface Amostra {
  tempo: number;
  x: number;
  y: number;
}

export function registrar(amostras: Amostra[], nova: Amostra): void {
  amostras.push(nova);
  if (amostras.length > 20) amostras.shift();
}

export function posicaoEm(amostras: Amostra[], tempo: number): { x: number; y: number } {
  for (let i = amostras.length - 1; i >= 0; i--) {
    const a = amostras[i]!;
    if (a.tempo > tempo) continue;
    const b = amostras[i + 1];
    if (!b) return a;
    const f = (tempo - a.tempo) / (b.tempo - a.tempo || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }
  return amostras[0]!;
}
