/** Acesso à API HTTP. O token fica em sessionStorage: cada aba pode usar uma conta. */
const CHAVE = 'vigilia.token';

export const sessao = {
  get token() {
    return sessionStorage.getItem(CHAVE);
  },
  set token(v: string | null) {
    if (v) sessionStorage.setItem(CHAVE, v);
    else sessionStorage.removeItem(CHAVE);
  },
};

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export async function api<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  const resposta = await fetch(`/api/${caminho}`, {
    method: metodo,
    headers: {
      ...(corpo ? { 'content-type': 'application/json' } : {}),
      ...(sessao.token ? { authorization: `Bearer ${sessao.token}` } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  }).catch(() => null);
  const dados = await resposta?.json().catch(() => null);
  if (!resposta?.ok) throw new ErroApi(resposta?.status ?? 0, dados?.erro ?? 'Servidor indisponível');
  return dados as T;
}
