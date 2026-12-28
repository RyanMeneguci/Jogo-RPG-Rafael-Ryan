import type { Forma, Habilidade, Status, TipoDano } from '@jogo/shared';

const STATUS: Record<Status, string> = {
  veneno: 'veneno', congelamento: 'congela', atordoamento: 'atordoa', sangramento: 'sangramento', queimadura: 'queima',
  lentidao: 'lentidão', fortalecido: '+30% de dano', protegido: '-40% de dano recebido', regeneracao: 'cura contínua',
  enfraquecido: 'enfraquece', furtivo: 'furtivo', agonia: 'dano crescente', imbuido: 'golpes envenenam',
  invulneravel: 'invulnerável', urso: 'forma de urso', lobo: 'forma de lobo',
};
const TIPO: Record<TipoDano, string> = {
  fisico: 'físico', fogo: 'de fogo', gelo: 'de gelo', raio: 'de raio', veneno: 'de veneno', sagrado: 'sagrado',
  sombra: 'sombrio', nenhum: '',
};

/** Linha de números de uma habilidade, para tooltips e para a ficha da classe. */
export function detalhesHabilidade(h: Habilidade, f: Forma): string {
  const porSegundo = f.t === 'zona' ? ' por segundo' : f.t === 'invocar' ? ' por golpe de cada servo' : '';
  return [
    h.custo ? `custo ${h.custo}` : 'sem custo',
    h.recarga ? `recarga ${h.recarga}s` : 'sem recarga',
    h.dano ? `dano ${Math.round(h.dano * 100)}% ${TIPO[h.tipo]}${porSegundo}` : '',
    'alcance' in f && f.alcance > 2 ? `alcance ${f.alcance}` : '',
    f.t === 'invocar' ? `${f.quantidade} por ${f.duracao}s` : '',
    ...h.efeitos.map((e) => `${STATUS[e.status]} (${e.duracao}s)`),
  ].filter(Boolean).join(' · ');
}
