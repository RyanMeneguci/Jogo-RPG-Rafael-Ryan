import { CLASSES, CURA_POCAO, FORMAS, RECARGA_POCAO, xpParaProximoNivel, type Classe, type Personagem } from '@jogo/shared';
import { el } from '../dom';
import { detalhesHabilidade } from './textos';

export interface AcoesHud {
  sair(): void;
  habilidade(i: number): void;
  pocao(): void;
  renascer(): void;
  painel(nome: 'inventario' | 'personagem' | 'passivas' | 'missoes'): void;
  retornar(): void;
}

/** Barras, atalhos com recarga, minimapa, registro de combate e tela de morte. */
export function criarHud(acoes: AcoesHud) {
  const nome = el('div', { className: 'hud-nome' });
  const barra = (tipo: string) => {
    const preenchido = el('i');
    const texto = el('span');
    const raiz = el('div', { className: `barra ${tipo}` }, preenchido, texto);
    const atualizar = (rotulo: string, atual: number, maximo: number, cor: string) => {
      preenchido.style.width = `${maximo ? (atual / maximo) * 100 : 100}%`;
      preenchido.style.background = cor;
      texto.textContent = `${rotulo} ${atual}/${maximo}`;
    };
    return { raiz, atualizar };
  };
  const vida = barra('vida');
  const recurso = barra('recurso');
  const xp = barra('xp');
  const barraAtalhos = el('div', { className: 'atalhos' });
  const minimapa = el('canvas', { width: 192, height: 192, className: 'minimapa' });
  const registro = el('div', { className: 'registro' });
  const status = el('div', { className: 'status' });
  const ouro = el('div', { className: 'ouro' });
  const aviso = el('div', { className: 'aviso', role: 'status' });
  const sair = el('button', { type: 'button', className: 'secundario', onclick: acoes.sair }, 'Trocar personagem');

  const textoMorte = el('p');
  const morte = el('div', { className: 'morte', hidden: true },
    el('h1', {}, 'Você morreu'), textoMorte,
    el('button', { type: 'button', onclick: acoes.renascer }, 'Renascer em Brasalva'),
  );

  const item = (rotulo: string, tecla: string, f: () => void) =>
    el('button', { type: 'button', title: `Tecla ${tecla}`, onclick: f, onmousedown: (ev: MouseEvent) => ev.preventDefault() }, rotulo);
  const botaoPersonagem = item('Personagem', 'C', () => acoes.painel('personagem'));
  const botaoPassivas = item('Passivas', 'K', () => acoes.painel('passivas'));
  const menu = el('nav', { className: 'menu' },
    item('Inventário', 'I', () => acoes.painel('inventario')), botaoPersonagem, botaoPassivas,
    item('Missões', 'J', () => acoes.painel('missoes')), item('Voltar à cidade', 'R', acoes.retornar), sair);

  const raiz = el('div', { className: 'hud' },
    el('div', { className: 'topo-esquerda' }, nome, ouro, status, menu),
    minimapa, registro, aviso,
    el('div', { className: 'rodape' },
      el('div', { className: 'linha' }, vida.raiz, recurso.raiz), barraAtalhos, xp.raiz,
    ),
    morte,
  );

  /** Um por habilidade e, por último, a poção (índice 6). */
  let atalhos: { raiz: HTMLElement; sombra: HTMLElement; tempo: HTMLElement; fim: number; total: number; custo: number }[] = [];
  let classe: Classe = CLASSES.barbaro;
  let recursoAtual = 0;
  let sumirAviso = 0;

  const criarAtalho = (tecla: string, rotulo: string, dica: string, custo: number, aoClicar: () => void) => {
    const sombra = el('i');
    const tempo = el('em');
    const botao = el('button', { type: 'button', className: 'atalho', title: dica, onclick: aoClicar },
      sombra, el('b', {}, tecla), el('span', {}, rotulo), tempo);
    // Sem foco, para as teclas continuarem valendo no jogo.
    botao.onmousedown = (ev) => ev.preventDefault();
    return { raiz: botao, sombra, tempo, fim: 0, total: 1, custo };
  };

  return {
    raiz,
    minimapa,
    status,
    personagem(p: Personagem) {
      classe = CLASSES[p.classe];
      this.ficha(p);
      atalhos = classe.habilidades.map((h, i) =>
        criarAtalho(String(i + 1), h.nome, `${h.nome}\n${h.descricao}\n${detalhesHabilidade(h, FORMAS[p.classe][i]!)}`,
          h.custo, () => acoes.habilidade(i)));
      atalhos.push(criarAtalho('Q', 'Poção', `Poção de vida\nRecupera ${CURA_POCAO * 100}% da vida · recarga ${RECARGA_POCAO}s`,
        0, acoes.pocao));
      barraAtalhos.replaceChildren(...atalhos.map((a) => a.raiz));
      morte.hidden = true;
    },
    /** Números que mudam durante o jogo. */
    ficha(p: Personagem) {
      nome.textContent = `${p.nome} · ${CLASSES[p.classe].nome} ${p.nivel}`;
      ouro.textContent = `Ouro: ${p.ouro.toLocaleString('pt-BR')}`;
      xp.atualizar('XP', p.xp, xpParaProximoNivel(p.nivel), '#8a6fd1');
      // Pontos sobrando chamam atenção no menu.
      botaoPersonagem.classList.toggle('pontos', p.pontosAtributo > 0);
      botaoPassivas.classList.toggle('pontos', p.pontosHabilidade > 0);
    },
    vida(atual: number, maximo: number) {
      vida.atualizar('Vida', atual, maximo, '#a32f2f');
    },
    recurso(v: number) {
      recursoAtual = v;
      recurso.atualizar(classe.recurso.nome, v, classe.recurso.maximo, classe.recurso.cor);
    },
    recarga(i: number, segundos: number, agora: number) {
      const a = atalhos[i];
      if (a) Object.assign(a, { fim: agora + segundos * 1000, total: segundos * 1000 });
    },
    emRecarga: (i: number, agora: number) => (atalhos[i]?.fim ?? 0) > agora,
    /** Chamado a cada quadro: atualiza a sombra de recarga. */
    quadro(agora: number) {
      for (const a of atalhos) {
        const resta = Math.max(0, a.fim - agora);
        a.sombra.style.height = `${(resta / a.total) * 100}%`;
        const texto = resta ? (resta > 3000 ? String(Math.ceil(resta / 1000)) : (resta / 1000).toFixed(1)) : '';
        if (a.tempo.textContent !== texto) a.tempo.textContent = texto;
        a.raiz.classList.toggle('sem-recurso', recursoAtual < a.custo);
      }
    },
    aviso(texto: string) {
      aviso.textContent = texto;
      aviso.classList.add('visivel');
      clearTimeout(sumirAviso);
      sumirAviso = window.setTimeout(() => aviso.classList.remove('visivel'), 1400);
    },
    morreu(por: string, ouroPerdido: number) {
      textoMorte.textContent = `Derrotado por ${por}. ${ouroPerdido ? `Você perdeu ${ouroPerdido} de ouro.` : 'Você não perdeu ouro.'}`;
      morte.hidden = false;
    },
    registrar(texto: string, tipo = '') {
      registro.append(el('p', { className: tipo }, texto));
      while (registro.childElementCount > 9) registro.firstElementChild!.remove();
    },
  };
}
