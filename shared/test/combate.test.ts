import { describe, expect, it } from 'vitest';
import {
  CLASSES, FORMAS, LISTA_CLASSES, ZONAS, acharCaminho, calcularDano, chanceEsquiva, danoContinuo, ehBenefico,
  poderBase, posicaoLivre, type EntradaDano,
} from '../src';

/** Sequência fixa no lugar do acaso: esquiva, crítico, bloqueio, variação. */
const sorte = (...v: number[]) => () => v.shift() ?? 0.5;
const base: EntradaDano = {
  poder: 10, multiplicador: 2, tipo: 'fogo', critico: 0.1, esquiva: 0.1, bloqueio: 0.1, resistencias: {}, defesa: 1,
};

describe('dano', () => {
  it('poder × multiplicador, sem modificadores', () => {
    expect(calcularDano(base, sorte(0.9, 0.9, 0.9, 0.5))).toEqual({ valor: 20, critico: false, esquivou: false, bloqueou: false });
  });
  it('crítico, bloqueio e esquiva', () => {
    expect(calcularDano(base, sorte(0.9, 0, 0.9, 0.5)).valor).toBe(30);
    expect(calcularDano(base, sorte(0.9, 0.9, 0, 0.5)).valor).toBe(10);
    expect(calcularDano(base, sorte(0))).toMatchObject({ valor: 0, esquivou: true });
  });
  it('resistência reduz, tem teto de 75%, e fraqueza aumenta', () => {
    const com = (fogo: number) => calcularDano({ ...base, resistencias: { fogo } }, sorte(0.9, 0.9, 0.9, 0.5)).valor;
    expect(com(0.5)).toBe(10);
    expect(com(5)).toBe(5);
    expect(com(-0.5)).toBe(30);
  });
  it('variação fica entre 90% e 110% e nunca zera', () => {
    expect(calcularDano(base, sorte(0.9, 0.9, 0.9, 0)).valor).toBe(18);
    expect(calcularDano(base, sorte(0.9, 0.9, 0.9, 1)).valor).toBe(22);
    expect(calcularDano({ ...base, poder: 0.01 }, sorte(0.9, 0.9, 0.9, 0.5)).valor).toBe(1);
  });
  it('atributo principal e nível aumentam o poder', () => {
    const { barbaro } = CLASSES;
    const mais = { ...barbaro.atributos, forca: 50 };
    expect(poderBase(barbaro, mais, 1)).toBeGreaterThan(poderBase(barbaro, barbaro.atributos, 1));
    expect(poderBase(barbaro, mais, 5)).toBeGreaterThan(poderBase(barbaro, mais, 1));
    expect(chanceEsquiva({ ...mais, destreza: 9999 })).toBe(0.35);
  });
  it('agonia cresce com o tempo; veneno não', () => {
    expect(danoContinuo('agonia', 100, 8)).toBeGreaterThan(danoContinuo('agonia', 100, 1));
    expect(danoContinuo('veneno', 100, 8)).toBe(danoContinuo('veneno', 100, 1));
    expect(danoContinuo('protegido', 100, 1)).toBe(0);
  });
});

describe('habilidades', () => {
  it('toda habilidade tem efeito prático', () => {
    for (const c of LISTA_CLASSES)
      c.habilidades.forEach((h, i) => {
        const f = FORMAS[c.id][i]!;
        const rotulo = `${c.nome}: ${h.nome}`;
        expect(h.dano > 0 || h.efeitos.length > 0 || f.t === 'salto', rotulo).toBe(true);
        // Formas sem alvo só fazem sentido com efeitos benéficos
        if (f.t === 'pessoal' || f.t === 'grupo') {
          expect(h.dano, rotulo).toBe(0);
          expect(h.efeitos.every((e) => ehBenefico(e.status)), rotulo).toBe(true);
        }
      });
  });
});

describe('zonas', () => {
  it('portais, chegadas e bandos ficam em lugar livre e alcançável', () => {
    for (const zona of Object.values(ZONAS)) {
      const chega = (p: { x: number; y: number }) => {
        expect(posicaoLivre(zona, p.x, p.y)).toBe(true);
        const fim = acharCaminho(zona, zona.inicio, p, 1e5).at(-1)!;
        expect(Math.hypot(fim.x - p.x, fim.y - p.y)).toBeLessThan(0.1);
      };
      zona.portais.forEach(chega);
      zona.ninhos.forEach(chega);
      for (const p of zona.portais) {
        const destino = ZONAS[p.destino]!;
        expect(posicaoLivre(destino, p.chegada.x, p.chegada.y)).toBe(true);
        // Chegar em cima do portal de volta causaria ida e volta infinita
        for (const volta of destino.portais) expect(Math.hypot(volta.x - p.chegada.x, volta.y - p.chegada.y)).toBeGreaterThan(1.5);
      }
    }
  });
});
