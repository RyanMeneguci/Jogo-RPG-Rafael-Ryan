/** Junta atributos, itens, conjuntos e passivas nos números finais do personagem. */
import { ATAQUES_BASICOS, CLASSES, PASSIVAS } from './classes';
import type { TipoDano } from './classes';
import { chanceCritico, chanceEsquiva, poderBase, resistenciasDaClasse, type Resistencias } from './combate';
import { velocidadeMovimento, vidaMaxima, type Atributos } from './formulas';
import { BONUS, CONJUNTOS, DANO_BONUS, SLOTS, fatorMelhoria, type IdBonus, type IdSet, type PoderLendario } from './itens';
import type { Personagem } from './protocolo';

export interface Ficha {
  atributos: Atributos;
  vidaMax: number;
  poder: number;
  critico: number;
  /** Multiplicador do acerto crítico (1,5 = +50%). */
  danoCritico: number;
  esquiva: number;
  bloqueio: number;
  resistencias: Resistencias;
  velocidade: number;
  intervaloAtaque: number;
  /** Multiplica o tempo de recarga. */
  recarga: number;
  /** Soma bruta de cada bônus, em unidades ou pontos percentuais. */
  bonus: Record<IdBonus, number>;
  poderes: Set<PoderLendario>;
  sets: Partial<Record<IdSet, number>>;
}

export function calcularFicha(p: Personagem): Ficha {
  const classe = CLASSES[p.classe];
  const b = Object.fromEntries(Object.keys(BONUS).map((k) => [k, 0])) as Record<IdBonus, number>;
  const poderes = new Set<PoderLendario>();
  const sets: Partial<Record<IdSet, number>> = {};
  let danoArma = 4 + p.nivel;
  let armadura = 0;

  for (const slot of SLOTS) {
    const item = p.equipados[slot];
    // Peça quebrada não ajuda em nada.
    if (!item || item.dur <= 0) continue;
    if (item.dano) danoArma = item.dano * fatorMelhoria(item);
    if (item.armadura) armadura += item.armadura * fatorMelhoria(item);
    if (item.tipo === 'escudo') b.bloqueio += 20;
    for (const a of item.afixos) b[a.b] += a.v;
    if (item.poder) poderes.add(item.poder);
    if (item.set) sets[item.set] = (sets[item.set] ?? 0) + 1;
  }
  for (const [id, n] of Object.entries(sets) as [IdSet, number][])
    for (const nivel of CONJUNTOS[id].bonus) if (n >= nivel.pecas) for (const [k, v] of nivel.dar) b[k] += v;
  for (const no of PASSIVAS[p.classe]) b[no.bonus] += no.valor * (p.passivas[no.id] ?? 0);

  const atributos: Atributos = {
    forca: p.atributos.forca + b.forca, destreza: p.atributos.destreza + b.destreza,
    inteligencia: p.atributos.inteligencia + b.inteligencia, vitalidade: p.atributos.vitalidade + b.vitalidade,
  };
  const pct = (k: IdBonus, max = Infinity) => Math.min(b[k], max) / 100;
  const res = (k: IdBonus) => Math.min(pct(k) + pct('resistencia'), 0.75);
  const fisico = (resistenciasDaClasse(classe).fisico ?? 0) + armadura / (armadura + 60 + 12 * p.nivel) + pct('armadura');
  return {
    atributos, poderes, sets, bonus: b,
    vidaMax: Math.round((vidaMaxima(atributos, p.nivel) + b.vida) * (1 + pct('vidaPct'))),
    poder: poderBase(classe, atributos, danoArma) * (1 + pct('dano')),
    critico: Math.min(chanceCritico(atributos) + pct('critico'), 0.6),
    danoCritico: 1.5 + pct('danoCritico'),
    esquiva: Math.min(chanceEsquiva(atributos) + pct('esquiva'), 0.45),
    bloqueio: pct('bloqueio', 50),
    resistencias: {
      fisico: Math.min(fisico, 0.75), fogo: res('resFogo'), gelo: res('resGelo'), raio: res('resRaio'),
      veneno: res('resVeneno'), sombra: res('resSombra'), sagrado: pct('resistencia', 75),
    },
    velocidade: velocidadeMovimento(atributos) * (1 + pct('velocidade', 40)),
    intervaloAtaque: ATAQUES_BASICOS[p.classe].intervalo / (1 + pct('velAtaque', 75)),
    recarga: 1 - pct('recarga', 40),
  };
}

/** Bônus de dano por tipo (fogo, gelo...). */
export const fatorTipo = (f: Ficha, tipo: TipoDano) => 1 + (DANO_BONUS[tipo] ? f.bonus[DANO_BONUS[tipo]!] / 100 : 0);
