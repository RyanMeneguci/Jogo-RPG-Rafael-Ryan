/** Balde de fichas: permite rajadas até `capacidade` e repõe `porSegundo`. */
export class Balde {
  private fichas: number;
  private ultimo: number;

  constructor(
    private readonly capacidade: number,
    private readonly porSegundo: number,
    private readonly agora: () => number = Date.now,
  ) {
    this.fichas = capacidade;
    this.ultimo = agora();
  }

  consumir(): boolean {
    const t = this.agora();
    this.fichas = Math.min(this.capacidade, this.fichas + ((t - this.ultimo) / 1000) * this.porSegundo);
    this.ultimo = t;
    if (this.fichas < 1) return false;
    this.fichas -= 1;
    return true;
  }
}

/** Um balde por chave (ex.: IP). */
export class LimitePorChave {
  private baldes = new Map<string, Balde>();

  constructor(
    private readonly capacidade: number,
    private readonly porSegundo: number,
  ) {}

  consumir(chave: string): boolean {
    // Proteção de memória: reinicia a tabela se crescer demais.
    if (this.baldes.size > 10_000) this.baldes.clear();
    let balde = this.baldes.get(chave);
    if (!balde) this.baldes.set(chave, (balde = new Balde(this.capacidade, this.porSegundo)));
    return balde.consumir();
  }
}
