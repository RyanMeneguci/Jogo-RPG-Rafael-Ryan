import { CLASSES, vidaMaxima, xpParaProximoNivel, type Personagem } from '@jogo/shared';
import { el } from '../dom';

/** Barras de vida, recurso e experiência, atalhos, minimapa e registro de eventos. */
export function criarHud(aoSair: () => void) {
  const nome = el('div', { className: 'hud-nome' });
  const barra = (classe: string) => {
    const preenchido = el('i');
    const texto = el('span');
    const raiz = el('div', { className: `barra ${classe}` }, preenchido, texto);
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
  const habilidades = el('div', { className: 'atalhos' });
  const minimapa = el('canvas', { width: 192, height: 192, className: 'minimapa' });
  const registro = el('div', { className: 'registro' });
  const status = el('div', { className: 'status' });
  const sair = el('button', { type: 'button', className: 'secundario', onclick: aoSair }, 'Trocar personagem');

  const raiz = el('div', { className: 'hud' },
    el('div', { className: 'topo-esquerda' }, nome, status, sair),
    minimapa,
    registro,
    el('div', { className: 'rodape' },
      el('div', { className: 'linha' }, vida.raiz, recurso.raiz),
      habilidades,
      xp.raiz,
    ),
  );

  return {
    raiz,
    minimapa,
    status,
    personagem(p: Personagem) {
      const c = CLASSES[p.classe];
      nome.textContent = `${p.nome} · ${c.nome} ${p.nivel}`;
      const hp = vidaMaxima(p.atributos, p.nivel);
      vida.atualizar('Vida', hp, hp, '#a32f2f');
      recurso.atualizar(c.recurso.nome, c.recurso.inicial, c.recurso.maximo, c.recurso.cor);
      xp.atualizar('XP', p.xp, xpParaProximoNivel(p.nivel), '#8a6fd1');
      habilidades.replaceChildren(...c.habilidades.map((h, i) =>
        el('div', { className: 'atalho', title: `${h.nome}: ${h.descricao} (disponível na Fase 2)` },
          el('b', {}, String(i + 1)), el('span', {}, h.nome)),
      ));
    },
    registrar(texto: string) {
      registro.append(el('p', {}, texto));
      while (registro.childElementCount > 6) registro.firstElementChild!.remove();
    },
  };
}
