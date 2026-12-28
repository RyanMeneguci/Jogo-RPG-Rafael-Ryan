/** Chat, grupo, convites e menu de outro jogador. */
import { CLASSES, obterZona, type CanalChat, type MembroGrupo, type MensagemCliente } from '@jogo/shared';
import { el } from '../dom';

type Canal = 'global' | 'grupo' | 'sussurro';

export function criarSocial(enviar: (m: MensagemCliente) => void, meuNome: () => string) {
  const linhas = el('div', { className: 'mensagens', role: 'log' });
  const canal = el('select', { ariaLabel: 'Canal' },
    el('option', { value: 'global' }, 'Global'), el('option', { value: 'grupo' }, 'Grupo'), el('option', { value: 'sussurro' }, 'Sussurro'));
  const para = el('input', { placeholder: 'Para', maxLength: 16, hidden: true, className: 'para' });
  const texto = el('input', { placeholder: 'Enter para conversar', maxLength: 200 });
  canal.onchange = () => (para.hidden = canal.value !== 'sussurro');
  const chat = el('form', { className: 'chat' }, linhas, el('div', { className: 'linha' }, canal, para, texto,
    // Sem um botão de envio, o navegador ignora o Enter quando há dois campos de texto.
    el('button', { type: 'submit', hidden: true }, 'Enviar')));
  chat.onsubmit = (ev) => {
    ev.preventDefault();
    const msg = texto.value.trim();
    if (msg) enviar({ t: 'chat', canal: canal.value as Canal, para: para.value.trim(), msg });
    texto.value = '';
    texto.blur();
  };

  const grupo = el('div', { className: 'grupo' });
  const convites = el('div', { className: 'convites' });
  const menu = el('div', { className: 'menu-jogador', hidden: true });

  const sussurrar = (nome: string) => {
    canal.value = 'sussurro';
    para.hidden = false;
    para.value = nome;
    texto.focus();
  };

  return {
    nos: [chat, grupo, convites, menu],
    focar: () => texto.focus(),
    chat(c: CanalChat, de: string, msg: string) {
      const embaixo = linhas.scrollHeight - linhas.scrollTop - linhas.clientHeight < 30;
      linhas.append(el('p', { className: `canal-${c}` }, ...(de ? [el('b', {}, `${de}: `)] : []), msg));
      while (linhas.childElementCount > 100) linhas.firstElementChild!.remove();
      if (embaixo) linhas.scrollTop = linhas.scrollHeight;
    },
    grupo(membros: MembroGrupo[]) {
      const lider = membros.find((m) => m.lider)?.nome === meuNome();
      grupo.replaceChildren(...membros.filter((m) => m.nome !== meuNome()).map((m) =>
        el('div', { className: 'membro' },
          el('span', { style: `color:${CLASSES[m.classe].cor}` }, `${m.lider ? '♛ ' : ''}${m.nome} ${m.nivel}`),
          el('div', { className: 'barra' }, el('i', { style: `width:${(m.vida / m.vidaMax) * 100}%;background:#a32f2f` })),
          el('small', {}, obterZona(m.zona)?.nome ?? ''),
          ...(lider ? [el('button', { type: 'button', className: 'secundario', title: 'Expulsar', onclick: () => enviar({ t: 'grupo', acao: 'expulsar', nome: m.nome }) }, '×')] : []),
        )),
        ...(membros.length ? [el('button', { type: 'button', className: 'secundario', onclick: () => enviar({ t: 'grupo', acao: 'sair', nome: '' }) }, 'Sair do grupo')] : []));
    },
    convite(tipo: 'grupo' | 'troca', de: string) {
      const responder = (acao: 'aceitar' | 'recusar') => () => {
        enviar({ t: tipo, acao, nome: '' });
        aviso.remove();
      };
      const aviso = el('div', { className: 'cartao-item' },
        el('p', {}, tipo === 'grupo' ? `${de} chamou você para o grupo.` : `${de} quer trocar itens.`),
        el('div', { className: 'linha' }, el('button', { type: 'button', onclick: responder('aceitar') }, 'Aceitar'),
          el('button', { type: 'button', className: 'secundario', onclick: responder('recusar') }, 'Recusar')));
      convites.append(aviso);
      setTimeout(() => aviso.remove(), 30_000);
    },
    abrirMenu(nome: string, x: number, y: number) {
      const opcao = (rotulo: string, f: () => void) => el('button', {
        type: 'button', className: 'secundario', onclick: () => {
          menu.hidden = true;
          f();
        },
      }, rotulo);
      menu.replaceChildren(el('b', {}, nome),
        opcao('Convidar para o grupo', () => enviar({ t: 'grupo', acao: 'convidar', nome })),
        opcao('Propor troca', () => enviar({ t: 'troca', acao: 'pedir', nome })),
        opcao('Sussurrar', () => sussurrar(nome)));
      menu.style.left = `${Math.min(x, innerWidth - 210)}px`;
      menu.style.top = `${Math.min(y, innerHeight - 180)}px`;
      menu.hidden = false;
    },
    fecharMenu: () => (menu.hidden = true),
  };
}
