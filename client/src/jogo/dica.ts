/** Janela flutuante de detalhes que segue o cursor. */
import {
  CONJUNTOS, NOME_SLOT, PODERES, RARIDADES, SLOTS, fatorMelhoria, podeUsar, textoBonus, valorVenda, type Item, type Personagem,
} from '@jogo/shared';
import { el } from '../dom';

const caixa = el('div', { className: 'dica', hidden: true });

export function esconderDica() {
  caixa.hidden = true;
}

/** Mostra `conteudo` enquanto o cursor estiver sobre o elemento. */
export function comDica<T extends HTMLElement>(alvo: T, conteudo: () => Node): T {
  const posicionar = (ev: PointerEvent) => {
    const { offsetWidth: w, offsetHeight: h } = caixa;
    caixa.style.left = `${Math.max(4, Math.min(ev.clientX + 14, innerWidth - w - 4))}px`;
    caixa.style.top = `${Math.max(4, Math.min(ev.clientY + 14, innerHeight - h - 4))}px`;
  };
  alvo.addEventListener('pointerenter', (ev) => {
    if (!caixa.isConnected) document.body.append(caixa);
    caixa.replaceChildren(conteudo());
    caixa.hidden = false;
    posicionar(ev);
  });
  alvo.addEventListener('pointermove', posicionar);
  alvo.addEventListener('pointerleave', esconderDica);
  return alvo;
}

function linhasItem(item: Item): HTMLElement {
  const r = RARIDADES[item.raridade];
  const slot = item.peca === 'anel' ? 'Anel' : NOME_SLOT[item.peca];
  const base = item.dano ?? item.armadura;
  return el('div', {},
    el('b', { style: `color:${r.cor}` }, item.nome + (item.mais ? ` +${item.mais}` : '')),
    el('p', { className: 'fraco' }, `${r.nome} · ${slot}${item.tipo ? ` · ${item.tipo}` : ''} · nível ${item.nivel}`),
    ...(base ? [el('p', {}, `${item.dano ? 'Dano' : 'Armadura'}: ${(base * fatorMelhoria(item)).toFixed(item.dano ? 1 : 0)}`)] : []),
    ...(item.tipo === 'escudo' ? [el('p', {}, '+20% Bloqueio')] : []),
    ...item.afixos.map((a) => el('p', { className: 'afixo' }, textoBonus(a.b, a.v))),
    ...(item.poder ? [el('p', { style: `color:${r.cor}` }, PODERES[item.poder])] : []),
  );
}

/** Detalhes do item, com a peça equipada ao lado para comparar. */
export function dicaItem(item: Item, p: Personagem): HTMLElement {
  const equipado = SLOTS.some((s) => p.equipados[s] === item);
  const corpo = linhasItem(item);
  if (item.set) {
    const c = CONJUNTOS[item.set];
    const tem = SLOTS.filter((s) => p.equipados[s]?.set === item.set).length;
    corpo.append(el('p', { style: `color:${RARIDADES.set.cor}` }, `${c.nome} (${tem} equipadas)`));
    for (const b of c.bonus) {
      corpo.append(el('p', { className: tem >= b.pecas ? 'afixo' : 'fraco' }, `${b.pecas} peças: ${b.dar.map(([k, v]) => textoBonus(k, v)).join(', ')}`));
    }
  }
  corpo.append(el('p', { className: item.dur ? 'fraco' : 'ruim' }, `Durabilidade ${item.dur}/${item.durMax} · venda ${valorVenda(item)}`));
  const motivo = podeUsar(p.classe, p.nivel, item);
  if (motivo) corpo.append(el('p', { className: 'ruim' }, motivo));
  const atual = item.peca === 'anel' ? p.equipados.anel1 : p.equipados[item.peca];
  if (equipado || !atual) return corpo;
  return el('div', { className: 'comparar' }, corpo, el('div', {}, el('p', { className: 'fraco' }, 'Equipado agora:'), linhasItem(atual)));
}
