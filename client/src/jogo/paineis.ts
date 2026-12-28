/** Janelas do jogo: inventário, personagem, passivas, missões, NPCs, leilão e troca. */
import {
  BONUS, CLASSES, ESPACOS_INVENTARIO, MELHORIA_MAXIMA, MISSOES, NIVEL_MAXIMO, NOME_SLOT, PASSIVAS, RARIDADES, SLOTS,
  calcularFicha, custoMelhoria, custoReinicio, custoReparo, liquidoLeilao, missaoDisponivel, podeAprender, podeUsar, precoCompra,
  recompensaMissao, taxaAnuncio, textoBonus, valorVenda,
  type Anuncio, type Atributos, type Item, type LadoTroca, type MensagemCliente, type Npc, type Personagem,
} from '@jogo/shared';
import { el } from '../dom';
import { comDica, dicaItem, esconderDica } from './dica';

export type NomePainel = 'inventario' | 'personagem' | 'passivas' | 'missoes' | 'npc' | 'troca';

const botao = (texto: string, onclick: () => void, o: { disabled?: boolean; className?: string; title?: string } = {}) =>
  el('button', { type: 'button', onclick, ...o }, texto);
const ouro = (v: number) => el('span', { className: 'ouro' }, `${v.toLocaleString('pt-BR')} ouro`);

export function criarPaineis(enviar: (m: MensagemCliente) => void) {
  const esquerda = el('section', { className: 'painel esquerda', hidden: true });
  const direita = el('section', { className: 'painel direita', hidden: true });
  let eu: Personagem | null = null;
  let lado: Exclude<NomePainel, 'inventario'> | null = null;
  let bolsa = false;
  let npc: Npc | null = null;
  let loja: Item[] = [];
  let anuncios: Anuncio[] = [];
  let troca: { meu: LadoTroca; outro: LadoTroca } | null = null;
  let aVender: number | null = null;
  let nivelMasmorra = 0;
  /** Descartar pede um segundo clique. */
  let descartando: number | null = null;
  /** Rolagem e campos sobrevivem ao redesenho. */
  const campos = new Map<string, string>();

  const campo = (nome: string, inicial: string, props: { type?: string; min?: string; ariaLabel?: string } = {}) => {
    const i = el('input', { ...props, value: campos.get(nome) ?? inicial });
    i.dataset['campo'] = nome;
    i.oninput = () => campos.set(nome, i.value);
    return i;
  };
  const numeroDe = (nome: string, padrao: number) => Math.max(0, Math.floor(Number(campos.get(nome) ?? padrao)) || 0);

  function celula(item: Item | null | undefined, vazio: string, aoClicar?: () => void, extra = ''): HTMLButtonElement {
    const b = el('button', { type: 'button', className: `celula ${extra}`, onclick: () => aoClicar?.() });
    if (!item) {
      b.append(el('small', {}, vazio));
      return b;
    }
    b.style.setProperty('--cor', RARIDADES[item.raridade].cor);
    b.classList.add('cheia');
    if (item.dur <= 0) b.classList.add('quebrada');
    if (podeUsar(eu!.classe, eu!.nivel, item)) b.classList.add('proibida');
    b.append(el('span', {}, SIMBOLO[item.peca]), ...(item.mais ? [el('small', {}, `+${item.mais}`)] : []));
    b.setAttribute('aria-label', item.nome);
    return comDica(b, () => dicaItem(item, eu!));
  }

  // ---------- Inventário ----------

  function acaoItem(i: number) {
    const item = eu!.inventario[i];
    if (!item) return;
    if (troca) {
      const atual = troca.meu.itens.map((x) => eu!.inventario.findIndex((y) => y?.id === x.id)).filter((x) => x >= 0);
      const nova = atual.includes(i) ? atual.filter((x) => x !== i) : [...atual, i];
      enviar({ t: 'oferta', itens: nova.slice(0, 12), ouro: troca.meu.ouro });
    } else if (lado === 'npc' && npc?.papel === 'mercador') enviar({ t: 'vender', i });
    else if (lado === 'npc' && npc?.papel === 'leiloeiro') {
      aVender = i;
      desenhar();
    } else enviar({ t: 'equipar', i });
  }

  function painelInventario(p: Personagem): Node[] {
    const dica = troca ? 'Clique para pôr ou tirar da oferta.'
      : lado === 'npc' && npc?.papel === 'mercador' ? 'Clique para vender.'
        : lado === 'npc' && npc?.papel === 'leiloeiro' ? 'Clique para escolher o que anunciar.'
          : 'Clique para equipar. Arraste para mover. Botão direito descarta.';
    const oferta = new Set(troca?.meu.itens.map((i) => i.id));
    const grade = Array.from({ length: ESPACOS_INVENTARIO }, (_, i) => {
      const item = p.inventario[i];
      const marcada = item && (oferta.has(item.id) || (aVender === i && npc?.papel === 'leiloeiro'));
      const c = celula(item, '', () => acaoItem(i), marcada ? 'marcada' : descartando === i ? 'descartando' : '');
      c.draggable = !!item;
      c.ondragstart = (ev) => ev.dataTransfer!.setData('text/plain', String(i));
      c.ondragover = (ev) => ev.preventDefault();
      c.ondrop = (ev) => {
        ev.preventDefault();
        const de = Number(ev.dataTransfer!.getData('text/plain'));
        if (Number.isInteger(de) && de !== i) enviar({ t: 'moverItem', de, para: i });
      };
      c.oncontextmenu = (ev) => {
        ev.preventDefault();
        if (!item || troca) return;
        if (descartando === i) enviar({ t: 'descartar', i });
        descartando = descartando === i ? null : i;
        desenhar();
      };
      return c;
    });
    return [
      el('div', { className: 'boneco' }, ...SLOTS.map((s) =>
        el('div', {}, celula(p.equipados[s], NOME_SLOT[s], () => p.equipados[s] && enviar({ t: 'desequipar', slot: s }))))),
      el('div', { className: 'grade' }, ...grade),
      el('p', { className: descartando !== null ? 'ruim' : 'fraco' }, descartando !== null ? 'Botão direito de novo destrói o item.' : dica),
      ouro(p.ouro),
    ];
  }

  // ---------- Personagem e passivas ----------

  function painelPersonagem(p: Personagem): Node[] {
    const f = calcularFicha(p);
    const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`;
    const nomes: [keyof Atributos, string][] = [
      ['forca', 'Força'], ['destreza', 'Destreza'], ['inteligencia', 'Inteligência'], ['vitalidade', 'Vitalidade'],
    ];
    const r = f.resistencias;
    const linhas: [string, string][] = [
      ['Poder', f.poder.toFixed(0)], ['Vida', String(f.vidaMax)], ['Ataques por segundo', (1 / f.intervaloAtaque).toFixed(2)],
      ['Crítico', `${pct(f.critico)} (×${f.danoCritico.toFixed(2)})`], ['Esquiva', pct(f.esquiva)], ['Bloqueio', pct(f.bloqueio)],
      ['Resistência física', pct(r.fisico ?? 0)], ['Fogo', pct(r.fogo ?? 0)], ['Gelo', pct(r.gelo ?? 0)], ['Raio', pct(r.raio ?? 0)],
      ['Veneno', pct(r.veneno ?? 0)], ['Sombra', pct(r.sombra ?? 0)], ['Velocidade', f.velocidade.toFixed(1)],
      ['Redução de recarga', pct(1 - f.recarga)],
    ];
    const extras = Object.entries(f.bonus).filter(([k, v]) =>
      v && ['roubo', 'recurso', 'ouro', 'xp', 'servos', 'armadilha', 'continuo', 'cura'].includes(k) || (v && k.startsWith('dano') && k.length > 4 && k !== 'danoCritico'));
    return [
      el('p', {}, `${CLASSES[p.classe].nome}, nível ${p.nivel}`),
      el('p', { className: 'destaque' }, `Pontos de atributo: ${p.pontosAtributo}`),
      ...nomes.map(([a, nome]) => {
        const total = Math.round(f.atributos[a]);
        const principal = CLASSES[p.classe].atributoPrincipal === a;
        return el('div', { className: 'linha-dado' },
          el('span', {}, nome + (principal ? ' ★' : '')), el('b', {}, String(total)),
          botao('+1', () => enviar({ t: 'atributo', a, n: 1 }), { disabled: p.pontosAtributo < 1 }),
          botao('+5', () => enviar({ t: 'atributo', a, n: 5 }), { disabled: p.pontosAtributo < 5 }),
        );
      }),
      el('p', { className: 'fraco' }, '★ aumenta o seu dano. Vitalidade dá vida; Destreza dá crítico e esquiva.'),
      ...linhas.map(([n, v]) => el('div', { className: 'linha-dado' }, el('span', {}, n), el('b', {}, v))),
      ...extras.map(([k, v]) => el('p', { className: 'afixo' }, textoBonus(k as keyof typeof BONUS, v))),
    ];
  }

  function painelPassivas(p: Personagem): Node[] {
    const nos = PASSIVAS[p.classe];
    return [
      el('p', { className: 'destaque' }, `Pontos de habilidade: ${p.pontosHabilidade}`),
      el('div', { className: 'arvore' }, ...CLASSES[p.classe].passivas.map((ramo, r) => {
        const gastos = nos.reduce((s, n) => s + (n.ramo === r ? p.passivas[n.id] ?? 0 : 0), 0);
        return el('div', {},
          el('h3', {}, ramo.nome), el('p', { className: 'fraco' }, `${ramo.foco} · ${gastos} pontos`),
          ...nos.filter((n) => n.ramo === r).map((n) => {
            const tem = p.passivas[n.id] ?? 0;
            const motivo = podeAprender(p.classe, p.passivas, p.pontosHabilidade, n.id);
            const b = el('button', {
              type: 'button', className: `no ${tem ? 'tem' : ''} ${n.max === 1 ? 'apice' : ''} ${motivo ? 'trancado' : ''}`,
              onclick: () => !motivo && enviar({ t: 'passiva', id: n.id }),
            }, el('b', {}, n.nome), el('span', {}, `${tem}/${n.max}`));
            return comDica(b, () => el('div', {},
              el('b', {}, n.nome), el('p', { className: 'afixo' }, `${textoBonus(n.bonus, n.valor)}${n.max > 1 ? ' por ponto' : ''}`),
              ...(tem && n.max > 1 ? [el('p', {}, `Agora: ${textoBonus(n.bonus, n.valor * tem)}`)] : []),
              ...(motivo ? [el('p', { className: 'ruim' }, motivo)] : []),
            ));
          }),
        );
      })),
    ];
  }

  // ---------- Missões ----------

  function painelMissoes(p: Personagem, comNpc: boolean): Node[] {
    const cartao = (id: string, acoes: Node[], progresso?: number) => {
      const m = MISSOES.find((x) => x.id === id)!;
      const r = recompensaMissao(m, p.nivel);
      return el('div', { className: 'cartao-item' },
        el('b', {}, m.nome), el('p', {}, m.texto),
        el('p', { className: 'fraco' }, `Recompensa: ${r.xp} XP, ${r.ouro} ouro${m.item ? `, item ${RARIDADES[m.item].nome.toLowerCase()} ou melhor` : ''}`),
        ...(progresso !== undefined ? [el('p', { className: progresso >= m.quantidade ? 'afixo' : '' }, `${progresso}/${m.quantidade}`)] : []),
        el('div', { className: 'linha' }, ...acoes));
    };
    const ativas = Object.entries(p.missoes.ativas).filter(([id]) => MISSOES.some((m) => m.id === id));
    const novas = MISSOES.filter((m) => missaoDisponivel(m, p.missoes, p.nivel));
    return [
      ...(ativas.length ? ativas.map(([id, n]) => {
        const pronta = n >= MISSOES.find((m) => m.id === id)!.quantidade;
        return cartao(id, [
          ...(comNpc && pronta ? [botao('Entregar', () => enviar({ t: 'missao', acao: 'entregar', id }))] : []),
          ...(!pronta ? [botao('Abandonar', () => enviar({ t: 'missao', acao: 'abandonar', id }), { className: 'secundario' })] : []),
          ...(!comNpc && pronta ? [el('span', { className: 'afixo' }, 'Fale com o Capitão Amaro')] : []),
        ], n);
      }) : [el('p', { className: 'fraco' }, 'Nenhuma missão ativa.')]),
      ...(comNpc ? [el('h3', {}, 'Disponíveis'), ...novas.map((m) => cartao(m.id, [botao('Aceitar', () => enviar({ t: 'missao', acao: 'aceitar', id: m.id }))]))]
        : [el('p', { className: 'fraco' }, 'Novas missões: Capitão Amaro, na praça de Brasalva.')]),
    ];
  }

  // ---------- NPCs ----------

  const linhaItem = (item: Item, ...resto: Node[]) => el('div', { className: 'linha-item' },
    celula(item, ''), el('span', { style: `color:${RARIDADES[item.raridade].cor}` }, item.nome), ...resto);

  function painelNpc(p: Personagem, n: Npc): Node[] {
    const fala = el('p', { className: 'fala' }, `“${n.fala}”`);
    switch (n.papel) {
      case 'mercador':
        return [fala, ouro(p.ouro), ...loja.map((i) => linhaItem(i, botao(`${precoCompra(i)}`, () => enviar({ t: 'comprar', id: i.id }), {
          disabled: p.ouro < precoCompra(i), title: 'Comprar',
        }))), el('p', { className: 'fraco' }, 'Para vender, clique nos itens do inventário. O estoque muda a cada 5 minutos.'),
        botao('Vender todos os comuns', () => p.inventario.forEach((i, k) => i?.raridade === 'comum' && enviar({ t: 'vender', i: k })), { className: 'secundario' })];
      case 'ferreiro': {
        const pecas = SLOTS.flatMap((s) => (p.equipados[s] ? [{ s, i: p.equipados[s]! }] : []));
        const total = pecas.reduce((t, { i }) => t + (i.dur < i.durMax ? custoReparo(i) : 0), 0);
        return [fala, ouro(p.ouro), botao(total ? `Reparar tudo por ${total}` : 'Tudo em ordem', () => enviar({ t: 'reparar' }), { disabled: !total || p.ouro < total }),
          el('h3', {}, 'Melhorar (+6% por nível)'),
          ...pecas.filter(({ i }) => i.dano || i.armadura).map(({ s, i }) => linhaItem(i, i.mais >= MELHORIA_MAXIMA
            ? el('small', {}, 'Máximo')
            : botao(`+${i.mais + 1}: ${custoMelhoria(i)}`, () => enviar({ t: 'melhorar', slot: s }), { disabled: p.ouro < custoMelhoria(i) })))];
      }
      case 'curandeiro':
        return [fala, ouro(p.ouro), botao('Curar (grátis)', () => enviar({ t: 'curar' })),
          el('p', {}, 'Devolve todos os pontos de atributo e de passivas para você distribuir de novo.'),
          botao(`Redistribuir por ${custoReinicio(p.nivel)}`, () => enviar({ t: 'reiniciar' }), { disabled: p.ouro < custoReinicio(p.nivel) })];
      case 'missoes':
        return [fala, ...painelMissoes(p, true)];
      case 'masmorra': {
        const max = Math.min(p.nivel + 3, NIVEL_MAXIMO);
        nivelMasmorra = Math.min(nivelMasmorra || p.nivel, max);
        const mudar = (d: number) => {
          nivelMasmorra = Math.max(1, Math.min(max, nivelMasmorra + d));
          desenhar();
        };
        return [fala, el('p', {}, 'Salas sorteadas a cada descida, uma sala de desafio e um chefe. Em grupo, todos entram na mesma masmorra e os inimigos têm mais vida.'),
          el('div', { className: 'linha nivel' }, botao('−', () => mudar(-1)), el('b', {}, `Nível ${nivelMasmorra}`), botao('+', () => mudar(1))),
          botao('Descer', () => enviar({ t: 'masmorra', nivel: nivelMasmorra }))];
      }
      case 'leiloeiro': {
        const item = aVender !== null ? p.inventario[aVender] : null;
        const preco = numeroDe('preco', 100);
        return [fala, ouro(p.ouro), el('h3', {}, 'Anunciar'),
          item ? linhaItem(item, campo('preco', '100', { type: 'number', min: '1', ariaLabel: 'Preço' }),
            botao('Anunciar', () => {
              enviar({ t: 'anunciar', i: aVender!, preco: numeroDe('preco', 100) });
              aVender = null;
            })) : el('p', { className: 'fraco' }, 'Clique em um item do inventário.'),
          ...(item && preco ? [el('p', { className: 'fraco' }, `Com preço ${preco}: taxa ${taxaAnuncio(preco)} agora, você recebe ${liquidoLeilao(preco)} na venda. Vale por 48 h.`)] : []),
          el('h3', {}, 'À venda'),
          ...(anuncios.length ? anuncios.map((a) => linhaItem(a.item, el('small', {}, a.meu ? 'seu' : a.vendedor), a.meu
            ? botao('Retirar', () => enviar({ t: 'leilao', acao: 'cancelar', id: a.id }), { className: 'secundario' })
            : botao(String(a.preco), () => enviar({ t: 'leilao', acao: 'comprar', id: a.id }), { disabled: p.ouro < a.preco, title: 'Comprar' })))
            : [el('p', { className: 'fraco' }, 'Nenhum anúncio.')]),
          botao('Atualizar', () => enviar({ t: 'leilao', acao: 'listar', id: '' }), { className: 'secundario' })];
      }
    }
  }

  function painelTroca(): Node[] {
    const { meu, outro } = troca!;
    const coluna = (l: LadoTroca, minha: boolean) => el('div', { className: l.pronto ? 'pronto' : '' },
      el('h3', {}, minha ? 'Você oferece' : `${l.nome} oferece`),
      ...l.itens.map((i) => linhaItem(i)), ouro(l.ouro), el('p', {}, l.pronto ? 'Confirmado' : 'Aguardando'));
    const posicoes = () => meu.itens.map((x) => eu!.inventario.findIndex((y) => y?.id === x.id)).filter((x) => x >= 0);
    return [
      el('div', { className: 'duas' }, coluna(meu, true), coluna(outro, false)),
      el('div', { className: 'linha' }, campo('ouroTroca', String(meu.ouro), { type: 'number', min: '0', ariaLabel: 'Ouro' }),
        botao('Oferecer ouro', () => enviar({ t: 'oferta', itens: posicoes(), ouro: numeroDe('ouroTroca', 0) }), { className: 'secundario' })),
      el('div', { className: 'linha' },
        botao('Confirmar', () => enviar({ t: 'troca', acao: 'confirmar', nome: '' }), { disabled: meu.pronto }),
        botao('Cancelar', () => enviar({ t: 'troca', acao: 'cancelar', nome: '' }), { className: 'secundario' })),
      el('p', { className: 'fraco' }, 'Mudar a oferta desfaz as duas confirmações. Confira antes de confirmar.'),
    ];
  }

  // ---------- Montagem ----------

  function montar(painel: HTMLElement, titulo: string, fechar: () => void, filhos: Node[]) {
    const corpo = painel.querySelector('.corpo');
    const rolagem = corpo?.scrollTop ?? 0;
    const ativo = document.activeElement;
    const foco = ativo instanceof HTMLInputElement && painel.contains(ativo) ? ativo.dataset['campo'] : undefined;
    const novo = el('div', { className: 'corpo' }, ...filhos);
    painel.replaceChildren(el('header', {}, el('h2', {}, titulo), botao('×', fechar, { className: 'secundario', title: 'Fechar' })), novo);
    novo.scrollTop = rolagem;
    if (foco) painel.querySelector<HTMLInputElement>(`[data-campo="${foco}"]`)?.focus();
  }

  function desenhar() {
    esconderDica();
    direita.hidden = !bolsa || !eu;
    esquerda.hidden = !lado || !eu;
    if (!eu) return;
    const p = eu;
    if (bolsa) montar(direita, 'Inventário', () => alternar('inventario'), painelInventario(p));
    if (!lado) return;
    const conteudo = {
      personagem: () => ['Personagem', painelPersonagem(p)] as const,
      passivas: () => ['Passivas', painelPassivas(p)] as const,
      missoes: () => ['Missões', painelMissoes(p, false)] as const,
      npc: () => [`${npc!.nome}, ${npc!.titulo}`, painelNpc(p, npc!)] as const,
      troca: () => ['Troca', painelTroca()] as const,
    }[lado]();
    montar(esquerda, conteudo[0], fecharLado, [...conteudo[1]]);
  }

  function fecharLado() {
    // Fechar a janela de troca é cancelar a troca.
    if (lado === 'troca' && troca) enviar({ t: 'troca', acao: 'cancelar', nome: '' });
    lado = null;
    npc = null;
    aVender = null;
    desenhar();
  }

  function alternar(nome: 'inventario' | 'personagem' | 'passivas' | 'missoes') {
    descartando = null;
    if (nome === 'inventario') bolsa = !bolsa;
    else if (lado === 'troca') return;
    else lado = lado === nome ? null : nome;
    desenhar();
  }

  return {
    nos: [esquerda, direita],
    alternar,
    ficha(p: Personagem) {
      eu = p;
      if (aVender !== null && !p.inventario[aVender]) aVender = null;
      if (bolsa || lado) desenhar();
    },
    abrirNpc(n: Npc) {
      if (troca) return;
      npc = n;
      lado = 'npc';
      if (n.papel === 'mercador') enviar({ t: 'loja' });
      if (n.papel === 'leiloeiro') enviar({ t: 'leilao', acao: 'listar', id: '' });
      if (n.papel === 'mercador' || n.papel === 'leiloeiro' || n.papel === 'ferreiro') bolsa = true;
      desenhar();
    },
    npcAberto: () => (lado === 'npc' ? npc : null),
    loja(itens: Item[]) {
      loja = itens;
      desenhar();
    },
    leilao(lista: Anuncio[]) {
      anuncios = lista;
      desenhar();
    },
    troca(t: typeof troca) {
      if (t && !troca) campos.delete('ouroTroca');
      troca = t;
      if (t) {
        lado = 'troca';
        bolsa = true;
      } else if (lado === 'troca') lado = null;
      desenhar();
    },
    fecharLado,
    /** Fecha tudo; devolve se havia algo aberto. */
    fecharTudo(): boolean {
      const havia = bolsa || !!lado;
      bolsa = false;
      fecharLado();
      return havia;
    },
  };
}

const SIMBOLO: Record<Item['peca'], string> = {
  arma: '⚔', secundaria: '⛨', capacete: '⛑', peitoral: '♜', luvas: '✋', cinto: '➰', botas: '♞', amuleto: '✦', anel: '◯',
};
