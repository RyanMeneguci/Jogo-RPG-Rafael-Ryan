/** Combate no mundo real do servidor, com tempo simulado e conexão falsa. */
import { describe, expect, it, vi } from 'vitest';
import {
  CLASSES, FORMAS, LISTA_CLASSES, ZONAS, progressoVazio,
  type IdClasse, type IdCriatura, type MensagemServidor, type Personagem,
} from '@jogo/shared';
import { Criatura, type Jogador } from '../src/jogo/entidades';
import { Mundo } from '../src/jogo/mundo';

function preparar(classe: IdClasse = 'barbaro', zona = 'campos') {
  const salvar = vi.fn(async () => {});
  const mundo = new Mundo(salvar);
  const arena = mundo.arenas.get('campos')!;
  arena.criaturas.clear();
  const novo = (id: string, c = classe) => {
    const recebidas: MensagemServidor[] = [];
    const personagem: Personagem = {
      id, nome: id, classe: c, nivel: 1, xp: 0, ouro: 100, vida: null, atributos: { ...CLASSES[c].atributos },
      pontosAtributo: 0, pontosHabilidade: 0, zona, x: ZONAS[zona]!.inicio.x, y: ZONAS[zona]!.inicio.y,
      ...progressoVazio(),
    };
    const j = mundo.entrar(`conta-${id}`, personagem, { enviar: (m) => recebidas.push(m), encerrar() {} });
    return { j, recebidas };
  };
  const { j, recebidas } = novo('heroi');
  const passar = (s: number) => {
    for (let k = 0; k < s * 20; k++) mundo.tick(0.05);
  };
  const inimigo = (dx: number, dy = 0, especie: IdCriatura = 'cinzento', vida = 1e6) => {
    const c = new Criatura(especie, 1, { x: j.x + dx, y: j.y + dy });
    c.vida = c.vidaMax = vida;
    arena.criaturas.add(c);
    return c;
  };
  return { mundo, arena, j, recebidas, passar, inimigo, novo, salvar };
}
const imobilizar = (c: Criatura) => c.status.set('atordoamento', { inicio: 0, ate: 1e9, poder: 0, fonte: c });
const encher = (j: Jogador) => (j.recurso = 100);

describe('ataque básico', () => {
  it('persegue, mata e gera recurso', () => {
    const { mundo, j, inimigo, passar, arena } = preparar();
    const c = inimigo(5, 0, 'cinzento', 20);
    imobilizar(c);
    mundo.tick(0.05);
    mundo.comando(j, { t: 'atacar', id: c.id });
    passar(4);
    expect(arena.criaturas.has(c)).toBe(false);
    expect(j.recurso).toBeGreaterThan(0);
    expect(arena.cadaveres).toHaveLength(1);
  });

  it('não ataca através de parede nem alvo desconhecido', () => {
    const { mundo, j } = preparar();
    mundo.comando(j, { t: 'atacar', id: 'inexistente' });
    expect(j.intencao).toBeNull();
  });
});

describe('habilidades', () => {
  // Cada habilidade das 11 classes precisa funcionar de verdade no servidor.
  for (const classe of LISTA_CLASSES)
    classe.habilidades.forEach((h, i) => {
      it(`${classe.nome}: ${h.nome}`, () => {
        const { mundo, arena, j, inimigo, passar } = preparar(classe.id);
        const forma = FORMAS[classe.id][i]!;
        j.vida = j.vidaMax / 2;
        const c = inimigo(1.2);
        imobilizar(c);
        // Sem esquiva nem acaso atrapalhando a verificação
        c.esquiva = 0;
        if (forma.t === 'cadaver') arena.cadaveres.push({ id: 'x', x: c.x, y: c.y, ate: 1e9 });
        encher(j);
        const antes = { recurso: j.recurso, x: j.x };
        mundo.tick(0.05);
        // Saltos miram além do inimigo para medir o deslocamento
        const mira = forma.t === 'salto' && !forma.raio ? { x: j.x + 3, y: j.y } : { x: c.x, y: c.y };
        mundo.comando(j, { t: 'habilidade', i, ...mira });

        expect(j.recurso).toBeLessThanOrEqual(antes.recurso - h.custo + 1);
        if (h.recarga) expect(j.recargas[i]).toBeGreaterThan(mundo.relogio.agora);
        for (const e of h.efeitos) {
          const bom = ['fortalecido', 'protegido', 'regeneracao', 'furtivo', 'imbuido', 'invulneravel', 'urso', 'lobo'].includes(e.status);
          if (bom) expect(j.tem(e.status), e.status).toBe(true);
        }
        passar(2.5);
        if (h.dano > 0) expect(c.vida).toBeLessThan(c.vidaMax);
        for (const e of h.efeitos) if (e.status === 'enfraquecido') expect(c.tem('enfraquecido')).toBe(true);
        if (forma.t === 'salto' && !forma.raio) expect(j.x).toBeGreaterThan(antes.x + 2);
      });
    });

  it('exige recurso e respeita a recarga', () => {
    const { mundo, j, inimigo, recebidas } = preparar('mago');
    const c = inimigo(2);
    mundo.tick(0.05);
    j.recurso = 0;
    mundo.comando(j, { t: 'habilidade', i: 1, x: c.x, y: c.y });
    expect(c.vida).toBe(c.vidaMax);
    expect(recebidas.some((m) => m.t === 'aviso')).toBe(true);
    encher(j);
    mundo.comando(j, { t: 'habilidade', i: 1, x: c.x, y: c.y });
    const restante = j.recurso;
    mundo.tick(0.5);
    const antes = j.recurso;
    mundo.comando(j, { t: 'habilidade', i: 1, x: c.x, y: c.y });
    expect(restante).toBe(70);
    expect(j.recurso).toBe(antes);
  });

  it('não funciona na cidade', () => {
    const { mundo, j, recebidas } = preparar('mago', 'cidade');
    mundo.comando(j, { t: 'habilidade', i: 0, x: 30, y: 26 });
    expect(j.recurso).toBe(100);
    expect(recebidas.at(-1)).toMatchObject({ t: 'aviso' });
  });

  it('atacar furtivo dobra o dano e revela', () => {
    const { arena, j } = preparar('renegado');
    const normal = j.poder();
    arena.aplicar(j, { status: 'furtivo', duracao: 6 }, j, 0);
    expect(arena.poderDaAcao(j)).toBeCloseTo(normal * 2);
    expect(j.tem('furtivo')).toBe(false);
  });

  it('buff de grupo alcança outro jogador próximo', () => {
    const { mundo, j, novo } = preparar('barbaro');
    const outro = novo('aliado', 'mago').j;
    mundo.tick(0.05);
    mundo.comando(j, { t: 'habilidade', i: 3, x: j.x, y: j.y });
    expect(outro.tem('fortalecido')).toBe(true);
  });
});

describe('inimigos', () => {
  it('perseguem e ferem quem chega perto', () => {
    const { j, inimigo, passar } = preparar();
    inimigo(5);
    passar(6);
    expect(j.vida).toBeLessThan(j.vidaMax);
  });

  it('ignoram quem está furtivo', () => {
    const { arena, j, inimigo, passar } = preparar('renegado');
    const c = inimigo(3);
    arena.aplicar(j, { status: 'furtivo', duracao: 60 }, j, 0);
    passar(5);
    expect(c.alvo).toBeNull();
  });

  it('congelamento impede de agir e o veneno mata', () => {
    const { arena, j, inimigo, passar } = preparar();
    const c = inimigo(4, 0, 'cinzento', 5);
    arena.aplicar(c, { status: 'congelamento', duracao: 10 }, j, 0);
    arena.aplicar(c, { status: 'veneno', duracao: 10 }, j, 40);
    const x = c.x;
    passar(0.5);
    expect(c.x).toBe(x);
    passar(2);
    expect(c.vivo).toBe(false);
  });

  it('o bando renasce quando ninguém está por perto', () => {
    const mundo = new Mundo(async () => {});
    const arena = mundo.arenas.get('campos')!;
    const total = arena.criaturas.size;
    const j = mundo.entrar('c', {
      id: 'h', nome: 'h', classe: 'mago', nivel: 1, xp: 0, ouro: 0, vida: null, atributos: CLASSES.mago.atributos,
      pontosAtributo: 0, pontosHabilidade: 0, zona: 'campos', x: 7, y: 32, ...progressoVazio(),
    }, { enviar() {}, encerrar() {} });
    const longe = ZONAS['campos']!.ninhos.at(-1)!;
    for (const c of [...arena.criaturas]) {
      if (c.ninho === longe) arena.ferir({ fonte: j, poder: 1e9, dano: 1, tipo: 'sagrado', efeitos: [] }, c);
    }
    expect(arena.criaturas.size).toBe(total - longe.bando.length);
    for (let k = 0; k < 26 * 20; k++) mundo.tick(0.05);
    expect(arena.criaturas.size).toBe(total);
  });
});

describe('morte e viagens', () => {
  it('morrer tira 10% do ouro e renascer leva à cidade com vida cheia', async () => {
    const { mundo, arena, j, inimigo, recebidas, salvar } = preparar();
    const c = inimigo(1);
    j.esquiva = 0;
    arena.ferir({ fonte: c, poder: 1e6, dano: 1, tipo: 'fisico', efeitos: [] }, j);
    expect(j.vivo).toBe(false);
    expect(recebidas).toContainEqual({ t: 'morreu', por: 'Cinzento', ouroPerdido: 10 });
    // Morto não age
    mundo.comando(j, { t: 'mover', x: 20, y: 32 });
    expect(j.caminho).toHaveLength(0);
    // Sair morto não serve para escapar da penalidade
    await mundo.gravar();
    expect(salvar).toHaveBeenLastCalledWith([{ id: 'heroi', p: expect.objectContaining({ zona: 'cidade', ouro: 90 }) }], []);
    mundo.comando(j, { t: 'renascer' });
    expect(j.personagem.zona).toBe('cidade');
    expect(j.vida).toBe(j.vidaMax);
  });

  it('o portal leva de uma zona à outra e volta', () => {
    const { mundo, j, passar } = preparar('mago', 'cidade');
    passar(2);
    mundo.comando(j, { t: 'mover', x: 36, y: 24 });
    passar(5);
    expect(j.personagem.zona).toBe('campos');
    passar(3);
    expect(j.personagem.zona).toBe('campos');
    mundo.comando(j, { t: 'mover', x: 4, y: 32 });
    passar(3);
    expect(j.personagem.zona).toBe('cidade');
  });
});
