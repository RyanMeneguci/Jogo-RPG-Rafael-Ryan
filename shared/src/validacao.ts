/** Regras de entrada, usadas pelo servidor (obrigatório) e pelo cliente (conveniência). */

/** Devolve a mensagem de erro, ou null se o valor for válido. */
export function validarUsuario(v: unknown): string | null {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_]{3,20}$/.test(v)) {
    return 'Usuário: 3 a 20 letras sem acento, números ou _';
  }
  return null;
}

export function validarSenha(v: unknown): string | null {
  // bcrypt só considera os primeiros 72 bytes; recusamos acima disso.
  if (typeof v !== 'string' || v.length < 8 || new TextEncoder().encode(v).length > 72) {
    return 'Senha: de 8 a 72 caracteres';
  }
  return null;
}

export function validarNomePersonagem(v: unknown): string | null {
  if (typeof v !== 'string' || !/^(?=.{3,16}$)\p{L}+(?: \p{L}+)?$/u.test(v)) {
    return 'Nome: 3 a 16 letras, com no máximo um espaço';
  }
  return null;
}

/** Chave para comparar nomes sem diferenciar maiúsculas nem acentos. */
export function chaveDeNome(nome: string): string {
  return nome.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
