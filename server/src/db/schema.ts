import type { Banco, Comando } from './banco';

/** Cada item é uma migração (lista de comandos). Nunca edite uma já publicada: acrescente outra. */
const MIGRACOES: string[][] = [
  [
    `CREATE TABLE contas (
      id TEXT PRIMARY KEY,
      usuario TEXT NOT NULL,
      usuario_chave TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      criada_em BIGINT NOT NULL
    )`,
    `CREATE TABLE sessoes (
      token_hash TEXT PRIMARY KEY,
      conta_id TEXT NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
      expira_em BIGINT NOT NULL
    )`,
    `CREATE TABLE personagens (
      id TEXT PRIMARY KEY,
      conta_id TEXT NOT NULL REFERENCES contas(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      nome_chave TEXT NOT NULL UNIQUE,
      classe TEXT NOT NULL,
      nivel INTEGER NOT NULL,
      xp BIGINT NOT NULL,
      ouro BIGINT NOT NULL,
      forca INTEGER NOT NULL,
      destreza INTEGER NOT NULL,
      inteligencia INTEGER NOT NULL,
      vitalidade INTEGER NOT NULL,
      pontos_atributo INTEGER NOT NULL,
      pontos_habilidade INTEGER NOT NULL,
      zona TEXT NOT NULL,
      x DOUBLE PRECISION NOT NULL,
      y DOUBLE PRECISION NOT NULL,
      criado_em BIGINT NOT NULL
    )`,
    'CREATE INDEX personagens_conta ON personagens (conta_id)',
  ],
  // Fase 2: vida atual (NULL = cheia)
  ['ALTER TABLE personagens ADD COLUMN vida INTEGER'],
  // Fases 3 e 4: inventário, equipamento, passivas e missões num JSON por personagem; leilão e correio
  [
    'ALTER TABLE personagens ADD COLUMN dados TEXT',
    `CREATE TABLE leilao (
      id TEXT PRIMARY KEY,
      vendedor_id TEXT NOT NULL,
      vendedor TEXT NOT NULL,
      item TEXT NOT NULL,
      preco BIGINT NOT NULL,
      expira BIGINT NOT NULL
    )`,
    `CREATE TABLE correio (
      id TEXT PRIMARY KEY,
      personagem_id TEXT NOT NULL,
      ouro BIGINT NOT NULL,
      item TEXT,
      motivo TEXT NOT NULL
    )`,
    'CREATE INDEX correio_personagem ON correio (personagem_id)',
  ],
];

/** Cada migração entra inteira ou não entra. `ate` só é usado em testes. */
export async function migrar(banco: Banco, ate = MIGRACOES.length): Promise<void> {
  await banco.consultar('CREATE TABLE IF NOT EXISTS migracoes (versao INTEGER PRIMARY KEY)');
  const feitas = await banco.consultar('SELECT versao FROM migracoes');
  for (let v = feitas.length; v < ate; v++) {
    await banco.transacao([
      ...MIGRACOES[v]!.map((sql): Comando => [sql, []]),
      ['INSERT INTO migracoes (versao) VALUES (?)', [v + 1]],
    ]);
  }
}
