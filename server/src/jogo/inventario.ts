/** Operações de inventário, equipamento e pontos. Devolvem o motivo da recusa, ou null. */
import { randomUUID } from 'node:crypto';
import {
  ESPACOS_INVENTARIO, MELHORIA_MAXIMA, NIVEL_MAXIMO, PASSIVAS, PONTOS_ATRIBUTO_POR_NIVEL, PONTOS_HABILIDADE_POR_NIVEL, SLOTS,
  CLASSES, armaInicial, custoMelhoria, custoReinicio, custoReparo, gerarItem, podeAprender, podeUsar, precoCompra, valorVenda,
  xpParaProximoNivel, type Atributos, type Item, type Slot,
} from '@jogo/shared';
import type { Jogador } from './entidades';

type Recusa = string | null;

/** Garante o tamanho da grade e entrega a arma inicial uma única vez. */
export function prepararInventario(j: Jogador): void {
  const p = j.personagem;
  while (p.inventario.length < ESPACOS_INVENTARIO) p.inventario.push(null);
  if (!p.kit) {
    p.kit = true;
    p.equipados.arma ??= armaInicial(p.classe, randomUUID());
  }
}

export const espacosLivres = (j: Jogador) => j.personagem.inventario.filter((i) => !i).length;

export function guardar(j: Jogador, item: Item): boolean {
  const k = j.personagem.inventario.indexOf(null);
  if (k < 0) return false;
  j.personagem.inventario[k] = item;
  j.fichaMudou = true;
  return true;
}

export function pagar(j: Jogador, ouro: number): boolean {
  if (j.personagem.ouro < ouro) return false;
  j.personagem.ouro -= ouro;
  j.fichaMudou = true;
  return true;
}

export function equipar(j: Jogador, i: number): Recusa {
  const { inventario, equipados, classe } = j.personagem;
  const item = inventario[i];
  if (!item) return null;
  const motivo = podeUsar(classe, j.nivel, item);
  if (motivo) return motivo;
  const slot: Slot = item.peca === 'anel' ? (equipados.anel1 && !equipados.anel2 ? 'anel2' : 'anel1') : item.peca;
  // Troca direta: a peça antiga ocupa o espaço da nova.
  inventario[i] = equipados[slot] ?? null;
  equipados[slot] = item;
  j.recalcular();
  return null;
}

export function desequipar(j: Jogador, slot: Slot): Recusa {
  const item = j.personagem.equipados[slot];
  if (!item) return null;
  if (!guardar(j, item)) return 'Inventário cheio';
  delete j.personagem.equipados[slot];
  j.recalcular();
  return null;
}

export function moverItem(j: Jogador, de: number, para: number): Recusa {
  const { inventario } = j.personagem;
  if (de >= inventario.length || para >= inventario.length) return null;
  [inventario[de], inventario[para]] = [inventario[para]!, inventario[de]!];
  j.fichaMudou = true;
  return null;
}

export function descartar(j: Jogador, i: number): Recusa {
  if (j.personagem.inventario[i]) {
    j.personagem.inventario[i] = null;
    j.fichaMudou = true;
  }
  return null;
}

// ---------- Mercador e ferreiro ----------

export function vender(j: Jogador, i: number): Recusa {
  const item = j.personagem.inventario[i];
  if (!item) return null;
  j.personagem.inventario[i] = null;
  j.personagem.ouro += valorVenda(item);
  j.fichaMudou = true;
  return null;
}

/** Estoque pessoal do mercador, renovado a cada 5 minutos ou ao subir de nível. */
export function estoque(j: Jogador, agora: number): Item[] {
  if (!j.loja || agora >= j.loja.ate || j.loja.nivel !== j.nivel) {
    const itens = Array.from({ length: 10 }, (_, k) =>
      gerarItem({ id: randomUUID(), nivel: j.nivel, classe: j.classe.id, raridade: k < 4 ? 'comum' : k < 9 ? 'magico' : 'raro' }));
    j.loja = { itens, ate: agora + 300, nivel: j.nivel };
  }
  return j.loja.itens;
}

export function comprar(j: Jogador, id: string, agora: number): Recusa {
  const itens = estoque(j, agora);
  const k = itens.findIndex((i) => i.id === id);
  if (k < 0) return 'Item não está mais à venda';
  if (!espacosLivres(j)) return 'Inventário cheio';
  if (!pagar(j, precoCompra(itens[k]!))) return 'Ouro insuficiente';
  guardar(j, itens.splice(k, 1)[0]!);
  return null;
}

export function reparar(j: Jogador): Recusa {
  const pecas = SLOTS.flatMap((s) => j.personagem.equipados[s] ?? []).filter((i) => i.dur < i.durMax);
  if (!pecas.length) return 'Nada para reparar';
  if (!pagar(j, pecas.reduce((s, i) => s + custoReparo(i), 0))) return 'Ouro insuficiente';
  for (const i of pecas) i.dur = i.durMax;
  j.recalcular();
  return null;
}

export function melhorar(j: Jogador, slot: Slot): Recusa {
  const item = j.personagem.equipados[slot];
  if (!item) return 'Nada equipado aqui';
  if (!item.dano && !item.armadura) return 'Joias não podem ser melhoradas';
  if (item.mais >= MELHORIA_MAXIMA) return 'Já está no máximo';
  if (!pagar(j, custoMelhoria(item))) return 'Ouro insuficiente';
  item.mais++;
  j.recalcular();
  return null;
}

/** Desgaste do equipamento. `fracao` é a parte da durabilidade máxima perdida. */
export function desgastar(j: Jogador, pecas: Item[], fracao: number): void {
  let quebrou = false;
  for (const i of pecas) {
    if (i.dur <= 0) continue;
    i.dur = Math.max(0, i.dur - Math.max(1, Math.round(i.durMax * fracao)));
    quebrou ||= i.dur === 0;
  }
  j.fichaMudou = true;
  if (quebrou) {
    j.recalcular();
    j.avisar('Uma peça quebrou! Procure o ferreiro.');
  }
}

// ---------- Níveis e pontos ----------

/** Devolve quantos níveis subiu. */
export function ganharXp(j: Jogador, xp: number): number {
  const p = j.personagem;
  if (p.nivel >= NIVEL_MAXIMO) return 0;
  p.xp += xp;
  let subiu = 0;
  while (p.nivel < NIVEL_MAXIMO && p.xp >= xpParaProximoNivel(p.nivel)) {
    p.xp -= xpParaProximoNivel(p.nivel);
    p.nivel++;
    p.pontosAtributo += PONTOS_ATRIBUTO_POR_NIVEL;
    p.pontosHabilidade += PONTOS_HABILIDADE_POR_NIVEL;
    subiu++;
  }
  if (p.nivel >= NIVEL_MAXIMO) p.xp = 0;
  j.fichaMudou = true;
  if (subiu) {
    j.recalcular();
    if (j.vivo) j.vida = j.vidaMax;
  }
  return subiu;
}

export function gastarAtributo(j: Jogador, a: keyof Atributos, n: number): Recusa {
  if (j.personagem.pontosAtributo < n) return 'Sem pontos de atributo';
  j.personagem.pontosAtributo -= n;
  j.personagem.atributos[a] += n;
  j.recalcular();
  return null;
}

export function aprender(j: Jogador, id: string): Recusa {
  const p = j.personagem;
  const motivo = podeAprender(p.classe, p.passivas, p.pontosHabilidade, id);
  if (motivo) return motivo;
  p.pontosHabilidade--;
  p.passivas[id] = (p.passivas[id] ?? 0) + 1;
  j.recalcular();
  return null;
}

/** Devolve todos os pontos gastos, por um preço. */
export function reiniciarPontos(j: Jogador): Recusa {
  const p = j.personagem;
  if (!pagar(j, custoReinicio(p.nivel))) return 'Ouro insuficiente';
  p.pontosHabilidade += PASSIVAS[p.classe].reduce((s, n) => s + (p.passivas[n.id] ?? 0), 0);
  p.passivas = {};
  const base = CLASSES[p.classe].atributos;
  for (const a of Object.keys(base) as (keyof Atributos)[]) {
    p.pontosAtributo += p.atributos[a] - base[a];
    p.atributos[a] = base[a];
  }
  j.recalcular();
  return null;
}
