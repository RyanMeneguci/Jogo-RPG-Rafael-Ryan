/** Fases 3 a 5 no mundo do servidor: itens, níveis, missões, grupo, troca, leilão, masmorra e gravação. */
import { describe, expect, it, vi } from 'vitest';
import {
  CLASSES, SLOTS, ZONAS, gerarItem, precoCompra, progressoVazio, taxaAnuncio, liquidoLeilao, valorVenda,
  type IdClasse, type Item, type MensagemServidor, type Personagem, type Raridade,
} from '@jogo/shared';
import { Criatura, type Jogador } from '../src/jogo/entidades';
import type { Lancamento } from '../src/jogo/leilao';
import { Mundo, type Progresso } from '../src/jogo/mundo';

function criar() {
  const gravar = vi.fn(async (_p: { id: string; p: Progresso }[], _l: Lancamento[]) => {});
  const mundo = new Mundo(gravar);
  const novo = (id: string, o: Partial<Personagem> = {}, classe: IdClasse = 'barbaro') => {
    const recebidas: MensagemServidor[] = [];
    const personagem: Personagem = {
      id, nome: id, classe, nivel: 1, xp: 0, ouro: 1000, vida: null, atributos: { ...CLASSES[classe].atributos }, pontosAtributo: 0,
      pontosHabilidade: 0, zona: 'cidade', x: 24, y: 26, ...progressoVazio(), ...o,
    };
    const j = mundo.entrar(`conta-${id}`, personagem, { enviar: (m) => recebidas.push(structuredClone(m)), encerrar() {} });
    const ultima = <T extends MensagemServidor['t']>(t: T) =>
      recebidas.filter((m) => m.t === t).at(-1) as Extract<MensagemServidor, { t: T }> | undefined;
    return { j, recebidas, ultima, avisou: () => ultima('aviso')?.msg ?? '' };
  };
  const passar = (s: number) => {
    for (let k = 0; k < s * 20; k++) mundo.tick(0.05);
  };
  return { mundo, novo, passar, gravar };
}
let seq = 0;
const item = (raridade: Raridade = 'comum', o: Partial<Item> = {}): Item =>
  ({ ...gerarItem({ id: `i${++seq}`, nivel: 1, classe: 'barbaro', raridade, peca: 'peitoral' }), ...o });
const ir = (j: Jogador, papel: string) => {
  const n = ZONAS['cidade']!.npcs.find((x) => x.papel === papel)!;
  Object.assign(j, { x: n.x, y: n.y, caminho: [] });
};
/** Tudo o que existe no mundo, para provar que nada some nem se duplica. */
const ids = (...js: Jogador[]) => js.flatMap((j) => [...j.personagem.inventario, ...SLOTS.map((s) => j.personagem.equipados[s])])
  .flatMap((i) => i?.id ?? []).sort();

describe('itens e progressão', () => {
  it('entrega a arma inicial uma única vez', () => {
    const { novo } = criar();
    const { j } = novo('ana');
    expect(j.personagem.equipados.arma?.nome).toContain('gasta');
    const { j: j2 } = novo('bia', { kit: true });
    expect(j2.personagem.equipados.arma).toBeUndefined();
  });

  it('equipar troca a peça, muda a ficha e respeita requisitos', () => {
    const { mundo, novo } = criar();
    const { j, avisou } = novo('ana');
    const forte = item('comum', { afixos: [{ b: 'vida', v: 100 }] });
    const alto = item('comum', { nivel: 50 });
    j.personagem.inventario[0] = forte;
    j.personagem.inventario[1] = alto;
    const vida = j.vidaMax;
    mundo.comando(j, { t: 'equipar', i: 0 });
    expect(j.vidaMax).toBe(vida + 100);
    expect(j.personagem.inventario[0]).toBeNull();
    mundo.comando(j, { t: 'equipar', i: 1 });
    expect(avisou()).toMatch('nível');
    mundo.comando(j, { t: 'desequipar', slot: 'peitoral' });
    expect(j.vidaMax).toBe(vida);
    expect(j.personagem.inventario[0]).toBe(forte);
  });

  it('abater dá experiência, ouro e missão; subir de nível dá pontos e vida cheia', () => {
    const { mundo, novo } = criar();
    const { j, ultima } = novo('ana', { zona: 'campos', x: 7, y: 32, xp: 95, missoes: { ativas: { cinzas: 0 }, feitas: [] } });
    const arena = mundo.arenas.get('campos')!;
    j.vida = 10;
    const c = new Criatura('cinzento', 1, { x: 9, y: 32 });
    arena.criaturas.add(c);
    arena.ferir({ fonte: j, poder: 1e6, dano: 1, tipo: 'fisico', efeitos: [] }, c);
    mundo.tick(0.05);
    expect(j.nivel).toBe(2);
    expect(j.personagem.pontosAtributo).toBe(5);
    expect(j.vida).toBe(j.vidaMax);
    expect(j.personagem.missoes.ativas['cinzas']).toBe(1);
    expect(ultima('ficha')!.personagem.nivel).toBe(2);
    mundo.comando(j, { t: 'atributo', a: 'forca', n: 6 });
    expect(j.personagem.atributos.forca).toBe(14);
    mundo.comando(j, { t: 'atributo', a: 'forca', n: 5 });
    expect(j.personagem.atributos.forca).toBe(19);
    mundo.comando(j, { t: 'passiva', id: '0-0' });
    expect(j.personagem.passivas['0-0']).toBe(1);
  });

  it('chefe derruba três itens, só o dono vê, e pegar exige proximidade', () => {
    const { mundo, novo } = criar();
    const { j, ultima, avisou } = novo('ana', { zona: 'campos', x: 7, y: 32 });
    const b = novo('bia', { zona: 'campos', x: 7, y: 33 });
    const arena = mundo.arenas.get('campos')!;
    const c = new Criatura('rei_cinza', 5, { x: 9, y: 32 });
    arena.criaturas.add(c);
    arena.ferir({ fonte: j, poder: 1e9, dano: 1, tipo: 'fisico', efeitos: [] }, c);
    mundo.tick(0.05);
    expect(j.chao).toHaveLength(3);
    expect(j.chao.some((s) => !['comum', 'magico'].includes(s.item.raridade))).toBe(true);
    expect(ultima('chao')!.itens).toHaveLength(3);
    expect(b.ultima('chao')).toBeUndefined();
    const alvo = j.chao[0]!;
    mundo.comando(b.j, { t: 'pegar', id: alvo.id });
    expect(j.chao).toHaveLength(3);
    Object.assign(j, { x: 30 });
    mundo.comando(j, { t: 'pegar', id: alvo.id });
    expect(avisou()).toBe('Muito longe');
    Object.assign(j, { x: alvo.x, y: alvo.y });
    mundo.comando(j, { t: 'pegar', id: alvo.id });
    expect(j.personagem.inventario).toContain(alvo.item);
  });

  it('morrer desgasta o equipamento e o ferreiro conserta', () => {
    const { mundo, novo } = criar();
    const { j } = novo('ana', { zona: 'campos', x: 7, y: 32 });
    j.esquiva = 0;
    const c = new Criatura('cinzento', 1, { x: 8, y: 32 });
    mundo.arenas.get('campos')!.ferir({ fonte: c, poder: 1e6, dano: 1, tipo: 'fisico', efeitos: [] }, j);
    const arma = j.personagem.equipados.arma!;
    expect(arma.dur).toBe(36);
    mundo.comando(j, { t: 'renascer' });
    mundo.comando(j, { t: 'reparar' });
    expect(arma.dur).toBe(36); // longe do ferreiro
    ir(j, 'ferreiro');
    mundo.comando(j, { t: 'reparar' });
    expect(arma.dur).toBe(arma.durMax);
    const poder = j.poder();
    mundo.comando(j, { t: 'melhorar', slot: 'arma' });
    expect(j.poder()).toBeGreaterThan(poder);
    expect(j.personagem.ouro).toBeLessThan(900);
  });

  it('mercador compra e vende pelo preço certo', () => {
    const { mundo, novo } = criar();
    const { j, ultima } = novo('ana');
    ir(j, 'mercador');
    mundo.comando(j, { t: 'loja' });
    const barato = ultima('loja')!.itens[0]!;
    mundo.comando(j, { t: 'comprar', id: barato.id });
    expect(j.personagem.ouro).toBe(1000 - precoCompra(barato));
    mundo.comando(j, { t: 'comprar', id: barato.id });
    expect(ids(j).filter((i) => i === barato.id)).toHaveLength(1);
    mundo.comando(j, { t: 'vender', i: 0 });
    expect(j.personagem.ouro).toBe(1000 - precoCompra(barato) + valorVenda(barato));
  });

  it('redistribuir devolve exatamente os pontos gastos', () => {
    const { mundo, novo } = criar();
    const { j } = novo('ana', { nivel: 3, pontosAtributo: 10, pontosHabilidade: 3 });
    mundo.comando(j, { t: 'atributo', a: 'vitalidade', n: 7 });
    mundo.comando(j, { t: 'passiva', id: '1-0' });
    ir(j, 'curandeiro');
    mundo.comando(j, { t: 'reiniciar' });
    expect(j.personagem).toMatchObject({ pontosAtributo: 10, pontosHabilidade: 3, passivas: {}, atributos: CLASSES.barbaro.atributos });
  });

  it('missão: aceitar, cumprir e receber uma vez só', () => {
    const { mundo, novo } = criar();
    const { j } = novo('ana');
    ir(j, 'missoes');
    mundo.comando(j, { t: 'missao', acao: 'aceitar', id: 'cinzas' });
    mundo.comando(j, { t: 'missao', acao: 'entregar', id: 'cinzas' });
    expect(j.personagem.missoes.feitas).toEqual([]);
    j.personagem.missoes.ativas['cinzas'] = 8;
    mundo.comando(j, { t: 'missao', acao: 'entregar', id: 'cinzas' });
    mundo.comando(j, { t: 'missao', acao: 'entregar', id: 'cinzas' });
    expect(j.personagem.missoes.feitas).toEqual(['cinzas']);
    expect(j.personagem.ouro).toBe(1050);
    expect(j.personagem.inventario.filter(Boolean)).toHaveLength(1);
  });
});

describe('social', () => {
  it('chat global, sussurro e grupo chegam a quem devem', () => {
    const { mundo, novo, passar } = criar();
    const [a, b, c] = [novo('ana'), novo('bia'), novo('caio')];
    mundo.comando(a.j, { t: 'chat', canal: 'global', para: '', msg: '  oi \n gente ' });
    expect(c.ultima('chat')).toMatchObject({ de: 'ana', msg: 'oi gente' });
    mundo.comando(a.j, { t: 'chat', canal: 'global', para: '', msg: 'spam' });
    expect(c.ultima('chat')!.msg).toBe('oi gente');
    passar(1);
    mundo.comando(a.j, { t: 'chat', canal: 'sussurro', para: 'BIA', msg: 'segredo' });
    expect(b.ultima('chat')!.msg).toBe('segredo');
    expect(c.ultima('chat')!.msg).toBe('oi gente');
  });

  it('grupo: convite, limite de quatro, divisão de experiência e troca de líder', () => {
    const { mundo, novo } = criar();
    const p = ['ana', 'bia', 'caio', 'duda', 'enzo'].map((n) => novo(n, { zona: 'campos', x: 7, y: 32 }));
    const [a, b] = p as [typeof p[0], typeof p[0]];
    for (const o of p.slice(1)) {
      mundo.comando(a.j, { t: 'grupo', acao: 'convidar', nome: o.j.nome });
      mundo.comando(o.j, { t: 'grupo', acao: 'aceitar', nome: '' });
    }
    expect(a.j.grupo!.membros).toHaveLength(4);
    expect(p[4]!.j.grupo).toBeNull();
    const arena = mundo.arenas.get('campos')!;
    const c = new Criatura('brutamontes', 1, { x: 8, y: 32 });
    arena.criaturas.add(c);
    arena.ferir({ fonte: a.j, poder: 1e6, dano: 1, tipo: 'fisico', efeitos: [] }, c);
    mundo.tick(0.05);
    expect(b.j.personagem.xp).toBeGreaterThan(0);
    expect(p[4]!.j.personagem.xp).toBe(0);
    mundo.comando(a.j, { t: 'grupo', acao: 'sair', nome: '' });
    expect(b.j.grupo!.lider).toBe(b.j);
    // Só o líder expulsa
    mundo.comando(p[2]!.j, { t: 'grupo', acao: 'expulsar', nome: 'bia' });
    expect(b.j.grupo).not.toBeNull();
  });

  function emTroca() {
    const m = criar();
    const a = m.novo('ana');
    const b = m.novo('bia');
    const [x, y] = [item('raro'), item('lendario')];
    a.j.personagem.inventario[0] = x;
    b.j.personagem.inventario[0] = y;
    m.mundo.comando(a.j, { t: 'troca', acao: 'pedir', nome: 'bia' });
    m.mundo.comando(b.j, { t: 'troca', acao: 'aceitar', nome: '' });
    return { ...m, a, b, x, y };
  }

  it('troca entrega tudo de uma vez e conserva itens e ouro', () => {
    const { mundo, a, b, x, y } = emTroca();
    const antes = ids(a.j, b.j);
    mundo.comando(a.j, { t: 'oferta', itens: [0, 0, 0], ouro: 300 });
    mundo.comando(b.j, { t: 'oferta', itens: [0], ouro: 0 });
    mundo.comando(a.j, { t: 'troca', acao: 'confirmar', nome: '' });
    expect(a.j.personagem.inventario[0]).toBe(x);
    mundo.comando(b.j, { t: 'troca', acao: 'confirmar', nome: '' });
    expect(a.j.personagem.inventario).toContain(y);
    expect(b.j.personagem.inventario).toContain(x);
    expect([a.j.personagem.ouro, b.j.personagem.ouro]).toEqual([700, 1300]);
    expect(ids(a.j, b.j)).toEqual(antes);
    expect(a.j.troca).toBeNull();
  });

  it('mudar a oferta no último instante desfaz a confirmação do outro', () => {
    const { mundo, a, b, y } = emTroca();
    mundo.comando(b.j, { t: 'oferta', itens: [0], ouro: 0 });
    mundo.comando(a.j, { t: 'troca', acao: 'confirmar', nome: '' });
    mundo.comando(b.j, { t: 'oferta', itens: [], ouro: 0 });
    mundo.comando(b.j, { t: 'troca', acao: 'confirmar', nome: '' });
    expect(a.j.troca).not.toBeNull();
    expect(b.j.personagem.inventario[0]).toBe(y);
  });

  it('o item ofertado não pode ser usado durante a troca, e sair cancela', async () => {
    const { mundo, a, b, x } = emTroca();
    mundo.comando(a.j, { t: 'oferta', itens: [0], ouro: 0 });
    for (const m of [{ t: 'descartar', i: 0 }, { t: 'equipar', i: 0 }] as const) mundo.comando(a.j, m);
    expect(a.j.personagem.inventario[0]).toBe(x);
    await mundo.remover(b.j);
    expect(a.j.troca).toBeNull();
    expect(a.j.personagem.inventario[0]).toBe(x);
  });

  it('leilão: vendedor offline recebe pelo correio, com a comissão descontada', async () => {
    const { mundo, novo, gravar } = criar();
    const a = novo('ana');
    const b = novo('bia');
    const x = item('raro');
    a.j.personagem.inventario[0] = x;
    ir(a.j, 'leiloeiro');
    ir(b.j, 'leiloeiro');
    mundo.comando(a.j, { t: 'anunciar', i: 0, preco: 400 });
    expect(a.j.personagem.ouro).toBe(1000 - taxaAnuncio(400));
    expect(a.j.personagem.inventario[0]).toBeNull();
    const id = b.ultima('leilao')?.anuncios[0]?.id ?? [...mundo.leilao.anuncios.keys()][0]!;
    mundo.comando(a.j, { t: 'leilao', acao: 'comprar', id });
    expect(mundo.leilao.anuncios.size).toBe(1);
    await mundo.remover(a.j);
    mundo.comando(b.j, { t: 'leilao', acao: 'comprar', id });
    mundo.comando(b.j, { t: 'leilao', acao: 'comprar', id });
    expect(b.j.personagem.ouro).toBe(600);
    expect(ids(b.j).filter((i) => i === x.id)).toHaveLength(1);
    await mundo.gravar();
    // Compra, remoção do anúncio e pagamento vão no mesmo lote.
    const [progressos, lancamentos] = gravar.mock.lastCall!;
    expect(progressos.map((p) => p.id)).toEqual(['bia']);
    expect(lancamentos.map((l) => l.t)).toEqual(['remover', 'carta']);
    const carta = lancamentos.find((l) => l.t === 'carta')!.carta;
    expect(carta).toMatchObject({ personagemId: 'ana', ouro: liquidoLeilao(400) });
  });

  it('anúncio vencido volta ao dono', () => {
    const { mundo, novo } = criar();
    const a = novo('ana');
    const x = item('raro');
    a.j.personagem.inventario[0] = x;
    ir(a.j, 'leiloeiro');
    mundo.comando(a.j, { t: 'anunciar', i: 0, preco: 400 });
    mundo.leilao.expirar(Date.now() + 49 * 3600 * 1000);
    expect(a.j.personagem.inventario).toContain(x);
    expect(mundo.leilao.anuncios.size).toBe(0);
  });
});

describe('masmorra', () => {
  it('o grupo divide a mesma masmorra; ela fecha depois de vazia; ninguém é salvo lá dentro', async () => {
    const { mundo, novo, passar, gravar } = criar();
    const a = novo('ana');
    const b = novo('bia');
    mundo.comando(a.j, { t: 'grupo', acao: 'convidar', nome: 'bia' });
    mundo.comando(b.j, { t: 'grupo', acao: 'aceitar', nome: '' });
    for (const o of [a, b]) {
      ir(o.j, 'masmorra');
      mundo.comando(o.j, { t: 'masmorra', nivel: 99 });
      expect(o.j.personagem.zona).toBe('cidade');
      mundo.comando(o.j, { t: 'masmorra', nivel: 2 });
    }
    expect(a.j.personagem.zona).toMatch(/^masmorra:/);
    expect(b.j.personagem.zona).toBe(a.j.personagem.zona);
    const total = mundo.arenas.size;
    await mundo.gravar();
    for (const { p } of gravar.mock.lastCall![0]) expect(p.zona).toBe('cidade');
    for (const o of [a, b]) mundo.comando(o.j, { t: 'retornar' });
    expect(a.j.personagem.zona).toBe('cidade');
    passar(185);
    expect(mundo.arenas.size).toBe(total - 1);
  });

  it('o chefe usa golpes especiais e os capangas somem com ele', () => {
    const { mundo, novo, passar } = criar();
    const { j } = novo('ana', { zona: 'campos', x: 7, y: 32 });
    const arena = mundo.arenas.get('campos')!;
    arena.criaturas.clear();
    const c = new Criatura('rei_cinza', 1, { x: 9, y: 32 });
    arena.criaturas.add(c);
    arena.aplicar(j, { status: 'invulneravel', duracao: 999 }, j, 0);
    passar(18);
    expect(c.especiais).toBeGreaterThanOrEqual(3);
    expect([...arena.criaturas].some((o) => o.capangaDe === c)).toBe(true);
    arena.ferir({ fonte: j, poder: 1e9, dano: 1, tipo: 'fisico', efeitos: [] }, c);
    expect(arena.criaturas.size).toBe(0);
  });
});

describe('gravação', () => {
  it('se o banco falha, nada se perde e a próxima tentativa leva tudo', async () => {
    const { mundo, novo, gravar } = criar();
    const a = novo('ana');
    a.j.personagem.inventario[0] = item('raro');
    ir(a.j, 'leiloeiro');
    mundo.comando(a.j, { t: 'anunciar', i: 0, preco: 50 });
    const silencio = vi.spyOn(console, 'error').mockImplementation(() => {});
    gravar.mockRejectedValueOnce(new Error('banco fora'));
    await mundo.remover(a.j);
    silencio.mockRestore();
    expect(mundo.temPendencia('ana')).toBe(true);
    await mundo.gravar();
    expect(mundo.temPendencia('ana')).toBe(false);
    const [progressos, lancamentos] = gravar.mock.lastCall!;
    expect(progressos[0]!.id).toBe('ana');
    expect(lancamentos.map((l) => l.t)).toEqual(['anunciar']);
  });
});
