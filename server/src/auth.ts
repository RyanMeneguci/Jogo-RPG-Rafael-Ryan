import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { validarSenha, validarUsuario } from '@jogo/shared';
import type { Repositorio } from './db/repositorio';
import { ErroHttp } from './erros';

const VALIDADE_SESSAO_MS = 7 * 24 * 60 * 60 * 1000;
const CUSTO_BCRYPT = 11;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export class Autenticacao {
  /** Hash usado quando o usuário não existe, para o tempo de resposta não denunciar isso. */
  private readonly hashFalso = bcrypt.hashSync(randomBytes(16).toString('hex'), CUSTO_BCRYPT);

  constructor(private readonly repo: Repositorio) {}

  async cadastrar(usuario: unknown, senha: unknown): Promise<string> {
    const erro = validarUsuario(usuario) ?? validarSenha(senha);
    if (erro) throw new ErroHttp(400, erro);
    const hash = await bcrypt.hash(senha as string, CUSTO_BCRYPT);
    const contaId = await this.repo.criarConta(usuario as string, hash);
    if (!contaId) throw new ErroHttp(409, 'Este usuário já existe');
    return this.abrirSessao(contaId);
  }

  async entrar(usuario: unknown, senha: unknown): Promise<string> {
    if (typeof usuario !== 'string' || typeof senha !== 'string' || validarSenha(senha)) {
      throw new ErroHttp(401, 'Usuário ou senha incorretos');
    }
    const conta = await this.repo.buscarConta(usuario);
    const confere = await bcrypt.compare(senha, conta?.senha_hash ?? this.hashFalso);
    if (!conta || !confere) throw new ErroHttp(401, 'Usuário ou senha incorretos');
    return this.abrirSessao(conta.id);
  }

  contaDoToken(token: string): Promise<string | null> {
    return this.repo.contaDaSessao(hashToken(token));
  }

  sair(token: string): Promise<void> {
    return this.repo.apagarSessao(hashToken(token));
  }

  private async abrirSessao(contaId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.repo.criarSessao(hashToken(token), contaId, Date.now() + VALIDADE_SESSAO_MS);
    return token;
  }
}
