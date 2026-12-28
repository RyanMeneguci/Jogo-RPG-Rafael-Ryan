import { describe, expect, it } from 'vitest';
import {
  LISTA_CLASSES, ZONAS, acharCaminho, chaveDeNome, lerMensagemCliente, posicaoLivre,
  validarNomePersonagem, validarSenha, validarUsuario, vidaMaxima, velocidadeMovimento, xpParaProximoNivel,
} from '../src';

describe('fórmulas', () => {
  const base = { forca: 10, destreza: 10, inteligencia: 10, vitalidade: 10 };
  it('vida cresce com vitalidade e nível', () => {
    expect(vidaMaxima(base, 1)).toBe(150);
    expect(vidaMaxima({ ...base, vitalidade: 11 }, 2)).toBe(168);
  });
  it('velocidade tem teto', () => {
    expect(velocidadeMovimento({ ...base, destreza: 10_000 })).toBe(5);
  });
  it('curva de XP é crescente e zera no nível 100', () => {
    for (let n = 1; n < 99; n++) expect(xpParaProximoNivel(n + 1)).toBeGreaterThan(xpParaProximoNivel(n));
    expect(xpParaProximoNivel(100)).toBe(0);
  });
});

describe('classes', () => {
  it('há 11, cada uma com 6 habilidades, 3 ramos e armas', () => {
    expect(LISTA_CLASSES).toHaveLength(11);
    for (const c of LISTA_CLASSES) {
      expect(c.habilidades).toHaveLength(6);
      expect(c.passivas).toHaveLength(3);
      expect(c.armas.length).toBeGreaterThan(0);
      // Nenhuma habilidade pode custar mais que o recurso máximo
      for (const h of c.habilidades) expect(h.custo).toBeLessThanOrEqual(c.recurso.maximo);
    }
  });
});

describe('validações', () => {
  it('usuário e senha', () => {
    expect(validarUsuario('ana_01')).toBeNull();
    expect(validarUsuario('a b')).not.toBeNull();
    expect(validarSenha('12345678')).toBeNull();
    expect(validarSenha('curta')).not.toBeNull();
    expect(validarSenha('ç'.repeat(37))).not.toBeNull(); // 74 bytes
  });
  it('nome de personagem', () => {
    expect(validarNomePersonagem('João Brasa')).toBeNull();
    expect(validarNomePersonagem('<script>')).not.toBeNull();
    expect(validarNomePersonagem(' Ana')).not.toBeNull();
    expect(chaveDeNome('JOÃO')).toBe(chaveDeNome('joao'));
  });
  it('recusa mensagens malformadas', () => {
    for (const m of ['', 'null', '[]', '{"t":"mover","x":"1","y":2}', '{"t":"mover","x":1e999,"y":1}', '{"t":"x"}']) {
      expect(lerMensagemCliente(m)).toBeNull();
    }
    expect(lerMensagemCliente('{"t":"mover","x":1,"y":2,"velocidade":99}')).toEqual({ t: 'mover', x: 1, y: 2 });
  });
});

describe('caminho', () => {
  const zona = ZONAS['cidade']!;
  /** Percorre os segmentos verificando colisão. */
  const percorreLivre = (origem: { x: number; y: number }, pontos: { x: number; y: number }[]) => {
    let a = origem;
    for (const b of pontos) {
      for (let f = 0; f <= 1; f += 0.02)
        expect(posicaoLivre(zona, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)).toBe(true);
      a = b;
    }
  };
  it('contorna construções', () => {
    const origem = { x: 8, y: 11 };
    const destino = { x: 16, y: 11 };
    const caminho = acharCaminho(zona, origem, destino);
    expect(caminho.length).toBeGreaterThan(1);
    expect(caminho.at(-1)).toEqual(destino);
    percorreLivre(origem, caminho);
  });
  it('destino dentro da parede termina em ponto livre', () => {
    const origem = { x: 24, y: 26 };
    const caminho = acharCaminho(zona, origem, { x: 11, y: 11 });
    const fim = caminho.at(-1)!;
    expect(posicaoLivre(zona, fim.x, fim.y)).toBe(true);
    percorreLivre(origem, caminho);
  });
  it('o ponto inicial é livre', () => {
    expect(posicaoLivre(zona, zona.inicio.x, zona.inicio.y)).toBe(true);
  });
});
