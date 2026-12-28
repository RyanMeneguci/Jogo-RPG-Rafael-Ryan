import { describe, expect, it } from 'vitest';
import {
  CLASSES, CONJUNTOS, LISTA_CLASSES, MISSOES, PASSIVAS, RARIDADES, SLOTS, ZONAS, acharCaminho, armaInicial, calcularFicha, faixaAfixo,
  gerarItem, gerarMasmorra, idMasmorra, lerMensagemCliente, missaoDisponivel, obterZona, podeAprender, podeUsar, posicaoLivre,
  precoCompra, progressoVazio, semeado, sortearRaridade, valorVenda, type IdClasse, type Item, type Personagem, type Raridade,
} from '../src';

const heroi = (classe: IdClasse = 'barbaro', nivel = 1): Personagem => ({
  id: 'h', nome: 'H', classe, nivel, xp: 0, ouro: 0, vida: null, atributos: { ...CLASSES[classe].atributos }, pontosAtributo: 0,
  pontosHabilidade: 0, zona: 'cidade', x: 24, y: 26, ...progressoVazio(),
});

describe('geração de itens', () => {
  it('respeita raridade, faixas e tipos em milhares de sorteios', () => {
    const acaso = semeado(42);
    for (let k = 0; k < 4000; k++) {
      const nivel = 1 + (k % 100);
      const classe = LISTA_CLASSES[k % 11]!;
      const i = gerarItem({ id: String(k), nivel, classe: classe.id }, acaso);
      const [min, max] = RARIDADES[i.raridade].afixos;
      expect(i.afixos.length).toBeGreaterThanOrEqual(min);
      expect(i.afixos.length).toBeLessThanOrEqual(max);
      expect(new Set(i.afixos.map((a) => a.b)).size).toBe(i.afixos.length);
      for (const a of i.afixos) {
        const [de, ate] = faixaAfixo(a.b, nivel);
        // Tolerância do arredondamento
        expect(a.v).toBeGreaterThanOrEqual(Math.min(1, de - 0.5));
        expect(a.v).toBeLessThanOrEqual(Math.max(1, ate + 0.5));
      }
      expect(!!i.poder).toBe(i.raridade === 'lendario');
      expect(!!i.set).toBe(i.raridade === 'set');
      expect(!!i.dano).toBe(i.peca === 'arma');
      expect(i.nome).not.toMatch(/undefined|NaN/);
      expect(precoCompra(i)).toBeGreaterThan(valorVenda(i));
      // Sempre existe alguém que possa usar
      expect(LISTA_CLASSES.some((c) => podeUsar(c.id, 100, i) === null)).toBe(true);
    }
  });
  it('raridades altas são raras, e a sorte ajuda', () => {
    const contar = (sorte: number) => {
      const acaso = semeado(7);
      const n: Record<Raridade, number> = { comum: 0, magico: 0, raro: 0, lendario: 0, set: 0 };
      for (let k = 0; k < 20_000; k++) n[sortearRaridade(sorte, 'comum', acaso)]++;
      return n;
    };
    const normal = contar(1);
    expect(normal.comum).toBeGreaterThan(normal.magico);
    expect(normal.magico).toBeGreaterThan(normal.raro);
    expect(normal.raro).toBeGreaterThan(normal.lendario);
    expect(normal.lendario / 20_000).toBeLessThan(0.02);
    expect(contar(4).lendario).toBeGreaterThan(normal.lendario * 2);
    const acaso = semeado(1);
    for (let k = 0; k < 500; k++) expect(['comum', 'magico']).not.toContain(sortearRaridade(1, 'raro', acaso));
  });
  it('classe, peso e nível restringem o uso', () => {
    const placas = gerarItem({ id: 'a', nivel: 1, classe: 'paladino', raridade: 'comum', peca: 'peitoral' }, () => 0.1);
    expect(placas.tipo).toBe('placas');
    expect(podeUsar('paladino', 1, placas)).toBeNull();
    expect(podeUsar('mago', 1, placas)).not.toBeNull();
    expect(podeUsar('paladino', 1, { ...placas, tipo: 'tecido' })).toBeNull();
    expect(podeUsar('paladino', 1, { ...placas, nivel: 2 })).toMatch('nível');
    for (const c of LISTA_CLASSES) expect(podeUsar(c.id, 1, armaInicial(c.id, 'x'))).toBeNull();
  });
});

describe('ficha', () => {
  it('arma, afixos e melhorias contam; peça quebrada não', () => {
    const p = heroi();
    const sem = calcularFicha(p);
    const arma: Item = { ...armaInicial('barbaro', 'x'), dano: 30, afixos: [{ b: 'forca', v: 10 }] };
    p.equipados.arma = arma;
    const com = calcularFicha(p);
    expect(com.poder).toBeCloseTo(30 * (1 + 24 * 0.02));
    p.equipados.arma = { ...arma, mais: 5 };
    expect(calcularFicha(p).poder).toBeCloseTo(com.poder * 1.3);
    p.equipados.arma = { ...arma, dur: 0 };
    expect(calcularFicha(p).poder).toBe(sem.poder);
  });
  it('conjunto só dá bônus com peças suficientes', () => {
    const p = heroi();
    const peca = (slot: 'capacete' | 'luvas' | 'botas'): Item => ({ ...armaInicial('barbaro', slot), dano: undefined, peca: slot, tipo: 'malha', set: 'cinza' });
    p.equipados.capacete = peca('capacete');
    expect(calcularFicha(p).bonus.dano).toBe(0);
    p.equipados.luvas = peca('luvas');
    expect(calcularFicha(p).bonus.dano).toBe(CONJUNTOS.cinza.bonus[0]!.dar[0]![1]);
    p.equipados.botas = peca('botas');
    expect(calcularFicha(p).danoCritico).toBeCloseTo(1.75);
  });
  it('limites seguram bônus absurdos', () => {
    const p = heroi();
    const tudo = (['critico', 'esquiva', 'bloqueio', 'resFogo', 'recarga', 'velAtaque', 'velocidade', 'armadura'] as const).map((b) => ({ b, v: 9999 }));
    p.equipados.anel1 = { ...armaInicial('barbaro', 'x'), dano: undefined, peca: 'anel', afixos: tudo };
    const f = calcularFicha(p);
    expect(f.critico).toBe(0.6);
    expect(f.esquiva).toBe(0.45);
    expect(f.bloqueio).toBe(0.5);
    expect(f.resistencias).toMatchObject({ fogo: 0.75, fisico: 0.75 });
    expect(f.recarga).toBeCloseTo(0.6);
  });
});

describe('passivas', () => {
  it('cada classe tem 3 ramos completos', () => {
    for (const c of LISTA_CLASSES) {
      expect(PASSIVAS[c.id]).toHaveLength(12);
      for (let r = 0; r < 3; r++) expect(PASSIVAS[c.id].filter((n) => n.ramo === r)).toHaveLength(4);
    }
  });
  it('exige pontos, ordem e máximo', () => {
    expect(podeAprender('mago', {}, 0, '0-0')).not.toBeNull();
    expect(podeAprender('mago', {}, 1, '0-0')).toBeNull();
    expect(podeAprender('mago', { '1-0': 10 }, 1, '0-1')).toMatch('5 pontos');
    expect(podeAprender('mago', { '0-0': 5 }, 1, '0-1')).toBeNull();
    expect(podeAprender('mago', { '0-0': 10 }, 1, '0-0')).not.toBeNull();
    expect(podeAprender('mago', {}, 1, '__proto__')).not.toBeNull();
  });
});

describe('masmorras', () => {
  it('a mesma semente gera o mesmo mapa, sempre percorrível', () => {
    for (let s = 1; s <= 60; s++) {
      const z = gerarMasmorra(s * 7919, 10);
      expect(gerarMasmorra(s * 7919, 10)).toEqual(z);
      expect(z.ninhos.length).toBeGreaterThanOrEqual(4);
      expect(z.ninhos.filter((n) => n.elite).length).toBe(1);
      for (const alvo of [...z.ninhos, ...z.portais]) {
        expect(posicaoLivre(z, alvo.x, alvo.y)).toBe(true);
        const fim = acharCaminho(z, z.inicio, alvo, 1e5).at(-1)!;
        expect(Math.hypot(fim.x - alvo.x, fim.y - alvo.y)).toBeLessThan(0.1);
      }
      expect(Math.hypot(z.portais[0]!.x - z.inicio.x, z.portais[0]!.y - z.inicio.y)).toBeGreaterThan(1.5);
    }
  });
  it('o id reconstrói a zona e ids estranhos são recusados', () => {
    expect(obterZona(idMasmorra(5, 9))!.nome).toContain('9');
    for (const id of ['masmorra:x:1', 'constructor', '', 'masmorra:1']) expect(obterZona(id)).toBeNull();
  });
});

describe('missões e NPCs', () => {
  it('requisitos existem e a sequência libera aos poucos', () => {
    for (const m of MISSOES) if (m.requer) expect(MISSOES.some((x) => x.id === m.requer)).toBe(true);
    const e = { ativas: {}, feitas: [] as string[] };
    const arcos = MISSOES.find((m) => m.id === 'arcos')!;
    expect(missaoDisponivel(arcos, e, 5)).toBe(false);
    expect(missaoDisponivel(arcos, { ...e, feitas: ['cinzas'] }, 5)).toBe(true);
    expect(missaoDisponivel(arcos, { ...e, feitas: ['cinzas', 'arcos'] }, 5)).toBe(false);
  });
  it('dá para chegar a todos os NPCs', () => {
    const z = ZONAS['cidade']!;
    expect(new Set(z.npcs.map((n) => n.papel)).size).toBe(6);
    for (const n of z.npcs) expect(posicaoLivre(z, n.x, n.y)).toBe(true);
  });
});

describe('mensagens novas', () => {
  it('recusa valores fora da faixa', () => {
    const ruins = [
      { t: 'equipar', i: -1 }, { t: 'equipar', i: 1.5 }, { t: 'desequipar', slot: '__proto__' }, { t: 'atributo', a: 'forca', n: -5 },
      { t: 'oferta', itens: [1, 'a'], ouro: 0 }, { t: 'oferta', itens: [], ouro: -1 }, { t: 'anunciar', i: 0, preco: 0 },
      { t: 'masmorra', nivel: 101 }, { t: 'chat', canal: 'sistema', para: '', msg: 'oi' }, { t: 'chat', canal: 'global', para: '', msg: 'x'.repeat(201) },
      { t: 'constructor' },
    ];
    for (const m of ruins) expect(lerMensagemCliente(JSON.stringify(m)), JSON.stringify(m)).toBeNull();
    for (const slot of SLOTS) expect(lerMensagemCliente(JSON.stringify({ t: 'melhorar', slot, x: 1 }))).toEqual({ t: 'melhorar', slot });
  });
});
