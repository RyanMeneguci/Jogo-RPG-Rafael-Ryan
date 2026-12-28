/** Erro cuja mensagem pode ser mostrada ao jogador. */
export class ErroHttp extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}
