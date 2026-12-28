# Vigília das Cinzas: arquitetura e plano

ARPG online de navegador, com inspiração no gênero de Diablo, mas com nome, mundo e arte próprios.

## 1. Visão geral

```
client/ (Canvas 2D)            server/ (Node, autoritativo)          Banco
 telas, entrada, desenho  ──HTTP──►  cadastro, login, personagens ──► SQLite (dev)
 interpolação             ◄──WS───►  mundo, tick 20 Hz, validação ──► PostgreSQL (prod)
                 └──────────── shared/ ────────────┘
            tipos, protocolo, fórmulas, classes, mapas, pathfinding
```

## 2. Decisões

| Decisão | Escolha | Motivo |
|---|---|---|
| Linguagem | TypeScript nos três pacotes | O protocolo e as fórmulas são verificados em compilação dos dois lados. |
| Monorepo | npm workspaces | Já vem com o Node, sem ferramenta extra. |
| Render | Canvas 2D | A cena isométrica tem centenas de objetos, não milhares. Sem dependência e simples de depurar. Todo o desenho fica em `client/src/render`, então dá para trocar por PixiJS (WebGL) se um dia houver efeitos pesados. |
| Rede | `ws` | Protocolo JSON explícito e tipado. Não precisamos dos fallbacks do Socket.IO. |
| HTTP | `node:http` | São poucas rotas. |
| Banco | `node:sqlite` e `pg` atrás de uma interface | O SQLite já vem no Node (sem compilar módulo nativo). O SQL é o mesmo nos dois. |
| Senhas | `bcryptjs` | bcrypt em JavaScript puro, instala sem compilador no Windows. |
| Sessão | Token aleatório, só o hash SHA-256 no banco | Revogável e sem segredo de assinatura para gerenciar. |

## 3. Servidor autoritativo

1. O cliente envia só intenções (`mover`, `atacar`, `equipar`, `comprar` etc.).
2. O servidor valida formato, limites e frequência, calcula o caminho (A*) e move o personagem no tick de 20 Hz.
3. O servidor envia a cada jogador só o que mudou num raio de 20 tiles, junto com os eventos de combate. O cliente desenha 100 ms no passado e interpola entre dois estados.

O cliente nunca informa a própria posição. Ainda não há predição local: em rede local o atraso é imperceptível. Se ele incomodar com latência real, a predição usa o mesmo pathfinding de `shared/`.

## 4. Modelo de dados

- `contas`, `sessoes`, `personagens`.
- `personagens.dados`: JSON com inventário, equipamento, passivas e missões. Isso é sempre lido e gravado inteiro com o personagem, então tabelas separadas só trariam mais consultas.
- `leilao` e `correio`: anúncios, e ouro ou itens a entregar a quem estava fora do jogo.

A gravação periódica (e na saída) junta personagens, anúncios e correio em **uma única transação**. Se o servidor cair, tudo volta ao mesmo instante: um item nunca fica com dois donos nem some. Se o banco falhar, o lote é tentado de novo.

Mudanças de esquema são migrações numeradas em `server/src/db/schema.ts`.

## 5. Plano detalhado da Fase 1

1. Monorepo, TypeScript, Vite, Vitest.
2. `shared`: atributos e fórmulas derivadas, as 11 classes como dados, protocolo, mapa da cidade, pathfinding, validações.
3. `server`: banco com migrações, cadastro/login, limite de tentativas, criação e exclusão de personagens, WebSocket autenticado, mundo com tick, salvamento de posição.
4. `client`: telas de conta e personagem, render isométrico, câmera, clique/segurar para mover, interpolação, HUD e minimapa.
5. Testes e verificação com dois jogadores ao mesmo tempo.

Pronto quando: duas contas entram na cidade e uma vê a outra andar; recarregar a página mantém o personagem e a posição; o servidor rejeita intenções inválidas.

## 6. Combate (Fase 2)

| Arquivo | Papel |
|---|---|
| `shared/src/combate.ts` | Fórmulas puras de dano, status e defesa |
| `shared/src/classes/formas.ts` | Como cada habilidade atinge: alvo, cone, projétil, área, invocação etc. |
| `shared/src/criaturas.ts` | Inimigos e servos |
| `server/src/jogo/arena.ts` | Simulação de uma zona: dano, status, projéteis, áreas, renascimento, transmissão |
| `server/src/jogo/habilidades.ts` | Executa cada forma e cobra custo e recarga |
| `server/src/jogo/ia.ts` | Decisões de inimigos e servos |
| `client/src/render/cache.ts` | Chão, obstáculos e minimapa como imagens prontas |

As habilidades são dados (números em `classes/index.ts`, forma em `formas.ts`). Criar uma nova só exige código se a forma também for nova.

Dano = poder × multiplicador × crítico (1,5 mais bônus) × bloqueio (0,5) × (1 − resistência, até 75%) × variação de 0,9 a 1,1.

## 7. Itens, social e masmorras (Fases 3 a 5)

| Arquivo | Papel |
|---|---|
| `shared/src/itens.ts` | Raridades, afixos, conjuntos, geração, preços |
| `shared/src/ficha.ts` | Números finais do personagem. O servidor usa para jogar; o cliente, para mostrar |
| `shared/src/classes/passivas.ts` | Nós das árvores |
| `shared/src/mapa/masmorra.ts` | Gera a masmorra a partir de uma semente |
| `server/src/jogo/mundo.ts` | Zonas, recompensas, comandos e gravação |
| `server/src/jogo/{inventario,grupos,trocas,leilao,missoes}.ts` | Regras de cada sistema |
| `client/src/jogo/{paineis,social,dica}.ts` | Janelas, chat e grupo, detalhes de item |

O id de uma masmorra leva a semente e o nível (`masmorra:<semente>:<nivel>`). Servidor e cliente geram o mesmo mapa a partir dele, e o mapa nunca passa pela rede. Uma masmorra vazia fecha depois de 3 minutos.

Medido com dois jogadores lutando sem parar: cerca de 3,5 KB/s enviados a cada um, sem compressão (perto de 12 MB por hora).

## 8. Suposições registradas

1. Necromante, Natispírito e Bruxo usam "Essência", mas cada um a gera de um jeito. O mesmo vale para o "Foco" do Caçador de Demônios e do Monge.
2. As 6 habilidades vão nas teclas 1 a 6. Q é a poção. E interage e R volta à cidade.
3. Morte: perde 10% do ouro e reaparece na cidade com a vida cheia. Sem perda de nível. Sair do jogo morto não evita a perda.
4. Pontos: 5 de atributo e 1 de habilidade por nível.
5. Uma conta tem até 12 personagens e só um online por vez.
6. O equilíbrio foi ajustado por simulação das 11 classes contra bandos e chefes, sem esquiva manual. Precisa de ajuste fino com jogadores reais.
7. A interface é pensada para desktop. Em telas pequenas ela se adapta, mas as habilidades usam teclado.
8. Não há combate na cidade nem entre jogadores.
9. O saque é individual: cada jogador vê e pega só os próprios itens, que somem com o tempo.
10. A poção é gratuita, limitada pela recarga.
11. Morrer também desgasta o equipamento. Peça quebrada para de dar bônus até o reparo, mas nunca é destruída.
12. Grupos existem só na memória: sair do jogo sai do grupo.
13. Leilão: taxa de 3% ao anunciar (mínimo 5) e 10% na venda, 48 horas, até 10 anúncios por personagem.
14. Quem sai dentro de uma masmorra volta na cidade.
15. Acima do nível 24, a progressão é pelas masmorras, que vão até 3 níveis acima do personagem.
