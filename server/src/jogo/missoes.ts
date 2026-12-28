import { randomUUID } from 'node:crypto';
import { MISSOES, ehMasmorra, gerarItem, missaoDisponivel, recompensaMissao } from '@jogo/shared';
import type { Criatura, Jogador } from './entidades';
import { espacosLivres, guardar } from './inventario';

const MAX_ATIVAS = 5;

/** Devolve o motivo da recusa, ou null. Em `entregar`, `premiar` recebe a experiência. */
export function comandoMissao(
  j: Jogador, acao: 'aceitar' | 'entregar' | 'abandonar', id: string, premiar: (xp: number) => void,
): string | null {
  const m = MISSOES.find((x) => x.id === id);
  const e = j.personagem.missoes;
  if (!m) return 'Missão inexistente';
  if (acao === 'aceitar') {
    if (!missaoDisponivel(m, e, j.nivel)) return 'Missão indisponível';
    if (Object.keys(e.ativas).length >= MAX_ATIVAS) return `Limite de ${MAX_ATIVAS} missões`;
    e.ativas[id] = 0;
  } else if (!Object.hasOwn(e.ativas, id)) return 'Você não tem esta missão';
  else if (acao === 'abandonar') delete e.ativas[id];
  else {
    if (e.ativas[id]! < m.quantidade) return 'Ainda não terminou';
    if (m.item && !espacosLivres(j)) return 'Libere um espaço no inventário';
    delete e.ativas[id];
    if (!e.feitas.includes(id)) e.feitas.push(id);
    const r = recompensaMissao(m, j.nivel);
    j.personagem.ouro += r.ouro;
    if (m.item) guardar(j, gerarItem({ id: randomUUID(), nivel: j.nivel, classe: j.classe.id, minimo: m.item }));
    premiar(r.xp);
  }
  j.fichaMudou = true;
  return null;
}

export function contarAbate(j: Jogador, c: Criatura): void {
  const { ativas } = j.personagem.missoes;
  for (const id of Object.keys(ativas)) {
    const m = MISSOES.find((x) => x.id === id);
    if (!m || ativas[id]! >= m.quantidade) continue;
    const { alvo } = m;
    const conta =
      alvo.t === 'qualquer' ||
      (alvo.t === 'especie' && alvo.especie === c.especie) ||
      (alvo.t === 'zona' && alvo.zona === j.personagem.zona) ||
      (alvo.t === 'masmorra' && ehMasmorra(j.personagem.zona) && !!c.tipo.chefe);
    if (!conta) continue;
    ativas[id]!++;
    j.fichaMudou = true;
    if (ativas[id] === m.quantidade) j.avisar(`Missão pronta: ${m.nome}`);
  }
}
