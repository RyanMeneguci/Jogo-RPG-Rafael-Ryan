import { randomUUID } from 'node:crypto';
import {
  ANUNCIOS_POR_PERSONAGEM, DURACAO_ANUNCIO_MS, liquidoLeilao, taxaAnuncio, type Item,
} from '@jogo/shared';
import type { Jogador } from './entidades';
import { espacosLivres, guardar, pagar } from './inventario';

export interface AnuncioSalvo {
  id: string;
  vendedorId: string;
  vendedor: string;
  item: Item;
  preco: number;
  expira: number;
}
/** Ouro ou item à espera do dono (offline ou sem espaço). */
export interface Carta {
  id: string;
  personagemId: string;
  ouro: number;
  item: Item | null;
  motivo: string;
}
/** Mudanças que o banco grava junto com os personagens, na mesma transação. */
export type Lancamento =
  | { t: 'anunciar'; anuncio: AnuncioSalvo }
  | { t: 'remover'; id: string }
  | { t: 'carta'; carta: Carta }
  | { t: 'lida'; id: string };

export class Leilao {
  readonly anuncios = new Map<string, AnuncioSalvo>();

  constructor(
    private readonly online: (id: string) => Jogador | undefined,
    private readonly lancar: (l: Lancamento) => void,
  ) {}

  listar(j: Jogador): void {
    this.recolher(j);
    const anuncios = [...this.anuncios.values()]
      .sort((a, b) => b.expira - a.expira)
      .slice(0, 200)
      .map(({ id, vendedor, vendedorId, item, preco, expira }) => ({ id, vendedor, item, preco, expira, meu: vendedorId === j.id }));
    j.conexao.enviar({ t: 'leilao', anuncios });
  }

  anunciar(j: Jogador, i: number, preco: number): string | null {
    const item = j.personagem.inventario[i];
    if (!item) return null;
    if ([...this.anuncios.values()].filter((a) => a.vendedorId === j.id).length >= ANUNCIOS_POR_PERSONAGEM) {
      return `Limite de ${ANUNCIOS_POR_PERSONAGEM} anúncios`;
    }
    if (!pagar(j, taxaAnuncio(preco))) return `A taxa é ${taxaAnuncio(preco)} de ouro`;
    j.personagem.inventario[i] = null;
    const anuncio = { id: randomUUID(), vendedorId: j.id, vendedor: j.nome, item, preco, expira: Date.now() + DURACAO_ANUNCIO_MS };
    this.anuncios.set(anuncio.id, anuncio);
    this.lancar({ t: 'anunciar', anuncio });
    return null;
  }

  comprar(j: Jogador, id: string): string | null {
    const a = this.anuncios.get(id);
    if (!a || a.expira < Date.now()) return 'Este item já foi vendido';
    if (a.vendedorId === j.id) return 'O anúncio é seu: use Retirar';
    if (!espacosLivres(j)) return 'Inventário cheio';
    if (!pagar(j, a.preco)) return 'Ouro insuficiente';
    this.retirar(a);
    guardar(j, a.item);
    this.entregar(a.vendedorId, liquidoLeilao(a.preco), null, `Venda de ${a.item.nome} no leilão`);
    return null;
  }

  cancelar(j: Jogador, id: string): string | null {
    const a = this.anuncios.get(id);
    if (!a || a.vendedorId !== j.id) return 'Anúncio não encontrado';
    if (!guardar(j, a.item)) return 'Inventário cheio';
    this.retirar(a);
    return null;
  }

  /** Devolve aos donos o que não foi vendido a tempo. */
  expirar(agora = Date.now()): void {
    for (const a of this.anuncios.values()) {
      if (a.expira >= agora) continue;
      this.retirar(a);
      this.entregar(a.vendedorId, 0, a.item, `${a.item.nome} não foi vendido`);
    }
  }

  /** Entrega o correio que couber no inventário. */
  recolher(j: Jogador): void {
    j.correio = j.correio.filter((c) => {
      if (c.item && !guardar(j, c.item)) return true;
      j.personagem.ouro += c.ouro;
      j.fichaMudou = true;
      this.lancar({ t: 'lida', id: c.id });
      j.conexao.enviar({ t: 'chat', canal: 'sistema', de: '', msg: `${c.motivo}${c.ouro ? `: +${c.ouro} de ouro` : ': item devolvido'}.` });
      return false;
    });
  }

  private retirar(a: AnuncioSalvo): void {
    this.anuncios.delete(a.id);
    this.lancar({ t: 'remover', id: a.id });
  }

  private entregar(personagemId: string, ouro: number, item: Item | null, motivo: string): void {
    const carta: Carta = { id: randomUUID(), personagemId, ouro, item, motivo };
    this.lancar({ t: 'carta', carta });
    const dono = this.online(personagemId);
    if (!dono) return;
    dono.correio.push(carta);
    this.recolher(dono);
  }
}
