import { CLASSES, LISTA_CLASSES, type Classe, type IdClasse, type Personagem } from '@jogo/shared';
import { api, ErroApi, sessao } from '../api';
import { app, el } from '../dom';
import { telaConta } from './conta';
import { telaJogo } from './jogo';

/** Ficha da classe escolhida na criação. */
function ficha(c: Classe): HTMLElement {
  const a = c.atributos;
  return el('div', { className: 'ficha' },
    el('h3', { style: `color:${c.cor}` }, c.nome),
    el('p', {}, c.resumo),
    el('p', {}, `Força ${a.forca} · Destreza ${a.destreza} · Inteligência ${a.inteligencia} · Vitalidade ${a.vitalidade}`),
    el('p', {}, el('b', { style: `color:${c.recurso.cor}` }, c.recurso.nome), `: ${c.recurso.descricao}`),
    el('p', {}, `Armas: ${c.armas.join(', ')} · Armadura: ${c.armadura}`),
    el('p', {}, `Passivas: ${c.passivas.map((r) => `${r.nome} (${r.foco.toLowerCase()})`).join(' · ')}`),
    el('ul', {}, ...c.habilidades.map((h, i) =>
      el('li', {},
        el('b', {}, `${i + 1}. ${h.nome}`),
        ` ${h.descricao} `,
        el('small', {}, [
          h.custo ? `custo ${h.custo}` : 'sem custo',
          h.recarga ? `recarga ${h.recarga}s` : 'sem recarga',
          h.dano ? `dano ${Math.round(h.dano * 100)}% ${h.tipo}` : '',
          ...h.efeitos.map((e) => `${e.status} ${e.duracao}s`),
        ].filter(Boolean).join(' · ')),
      ),
    )),
  );
}

export async function telaPersonagens(aviso = ''): Promise<void> {
  let personagens: Personagem[];
  try {
    ({ personagens } = await api<{ personagens: Personagem[] }>('GET', 'personagens'));
  } catch (e) {
    if ((e as ErroApi).status === 401) sessao.token = null;
    return telaConta((e as Error).message);
  }

  const erro = el('p', { className: 'erro', role: 'alert' }, aviso);

  const lista = el('ul', { className: 'lista' }, ...personagens.map((p) => {
    const apagar = el('button', { className: 'secundario', type: 'button' }, 'Excluir');
    apagar.onclick = async () => {
      // Segundo clique confirma, sem diálogo bloqueante.
      if (apagar.dataset['confirmar'] !== '1') {
        apagar.dataset['confirmar'] = '1';
        apagar.textContent = 'Confirmar exclusão';
        return;
      }
      try {
        await api('DELETE', `personagens/${p.id}`);
        await telaPersonagens();
      } catch (e) {
        erro.textContent = (e as Error).message;
      }
    };
    return el('li', {},
      el('span', {}, el('b', { style: `color:${CLASSES[p.classe].cor}` }, p.nome), ` ${CLASSES[p.classe].nome}, nível ${p.nivel}`),
      el('button', { type: 'button', onclick: () => telaJogo(p.id) }, 'Jogar'),
      apagar,
    );
  }));

  let escolhida: IdClasse = 'barbaro';
  const detalhes = el('div', {}, ficha(CLASSES[escolhida]));
  const opcoes = LISTA_CLASSES.map((c) => {
    const b = el('button', { type: 'button', className: 'classe' }, c.nome);
    b.style.setProperty('--cor', c.cor);
    b.setAttribute('aria-pressed', String(c.id === escolhida));
    b.onclick = () => {
      escolhida = c.id;
      opcoes.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      detalhes.replaceChildren(ficha(c));
    };
    return b;
  });

  const nome = el('input', { name: 'nome', placeholder: 'Nome do personagem', maxLength: 16 });
  const criar = el('form', {},
    el('h2', {}, 'Novo personagem'),
    el('div', { className: 'classes' }, ...opcoes),
    el('div', { className: 'linha' }, nome, el('button', { type: 'submit' }, 'Criar')),
    detalhes,
  );
  criar.onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      await api('POST', 'personagens', { nome: nome.value.trim(), classe: escolhida });
      await telaPersonagens();
    } catch (e) {
      erro.textContent = (e as Error).message;
    }
  };

  const sair = el('button', { type: 'button', className: 'secundario' }, 'Sair da conta');
  sair.onclick = async () => {
    await api('POST', 'sair').catch(() => {});
    sessao.token = null;
    telaConta();
  };

  app().replaceChildren(
    el('main', { className: 'centro' },
      el('div', { className: 'cartao largo' },
        el('h1', {}, 'Seus personagens'),
        personagens.length ? lista : el('p', { className: 'sub' }, 'Nenhum ainda. Crie o primeiro abaixo.'),
        erro, criar, sair,
      ),
    ),
  );
}
