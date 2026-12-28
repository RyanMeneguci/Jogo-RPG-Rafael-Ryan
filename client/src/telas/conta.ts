import { validarSenha, validarUsuario } from '@jogo/shared';
import { api, sessao } from '../api';
import { app, el } from '../dom';
import { telaPersonagens } from './personagens';

/** Tela de login e cadastro. */
export function telaConta(aviso = ''): void {
  const usuario = el('input', { name: 'usuario', placeholder: 'Usuário', autocomplete: 'username', maxLength: 20 });
  const senha = el('input', { name: 'senha', type: 'password', placeholder: 'Senha', autocomplete: 'current-password' });
  const erro = el('p', { className: 'erro', role: 'alert' }, aviso);
  const botoes = [
    el('button', { type: 'submit', value: 'login' }, 'Entrar'),
    el('button', { type: 'submit', value: 'cadastro', className: 'secundario' }, 'Criar conta'),
  ];
  const form = el('form', { className: 'cartao conta' },
    el('h1', {}, 'Vigília das Cinzas'),
    el('p', { className: 'sub' }, 'As brasas ainda não se apagaram.'),
    usuario, senha, erro, ...botoes,
  );

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const rota = (ev.submitter as HTMLButtonElement | null)?.value ?? 'login';
    if (rota === 'cadastro') {
      const problema = validarUsuario(usuario.value) ?? validarSenha(senha.value);
      if (problema) return void (erro.textContent = problema);
    }
    botoes.forEach((b) => (b.disabled = true));
    try {
      const { token } = await api<{ token: string }>('POST', rota, { usuario: usuario.value, senha: senha.value });
      sessao.token = token;
      await telaPersonagens();
    } catch (e) {
      erro.textContent = (e as Error).message;
      botoes.forEach((b) => (b.disabled = false));
    }
  };

  app().replaceChildren(el('main', { className: 'centro' }, form));
  usuario.focus();
}
