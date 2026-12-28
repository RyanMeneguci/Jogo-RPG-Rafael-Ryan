# Vigília das Cinzas

ARPG online de navegador, isométrico, com servidor autoritativo. Estado atual: **as 5 fases do plano estão prontas**.

## Como executar

Requer Node.js 24 ou mais novo.

```powershell
npm install
```

```powershell
npm run dev
```

Abra http://localhost:5173. Para testar o multijogador, abra uma segunda aba e crie outra conta (cada aba tem sua própria sessão).

### Produção

```powershell
npm run build
```

```powershell
npm start
```

O servidor entrega o cliente compilado em http://localhost:3000. Variáveis de ambiente estão em [.env.example](.env.example). Para PostgreSQL, defina `DATABASE_URL` no ambiente antes de iniciar. O arquivo `.env` não é carregado automaticamente. Em exposição pública, use HTTPS por meio de um proxy reverso.

### Jogar pela internet (Render + Neon, planos grátis)

1. Em https://neon.tech, crie um projeto na região **AWS US East (N. Virginia)** e copie a *connection string*.
2. Em https://render.com, escolha **New → Blueprint** e selecione este repositório. A configuração está em [render.yaml](render.yaml).
3. Quando o Render pedir `DATABASE_URL`, cole a connection string. Ela contém a senha do banco: não a coloque no repositório.

O endereço do jogo aparece no painel do Render. Depois de 15 minutos sem uso o servidor dorme, e o primeiro acesso leva cerca de 1 minuto. Cada envio para o branch `main` atualiza o jogo.

### Testes

```powershell
npm test
```

```powershell
npm run typecheck
```

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `shared/` | Protocolo, fórmulas, 11 classes, passivas, combate, criaturas, itens, missões, mapas, masmorras, pathfinding, validações |
| `server/` | API HTTP, WebSocket, mundo autoritativo, banco |
| `client/` | Telas, render isométrico em Canvas 2D, HUD, janelas, chat |
| `docs/` | [Arquitetura, plano e suposições](docs/ARQUITETURA.md) |

## Controles

| Ação | Como |
|---|---|
| Andar | Clique no chão, ou segure o botão esquerdo |
| Atacar | Clique em um inimigo: o personagem vai até ele e continua atacando |
| Habilidades | Teclas `1` a `6`, na direção do cursor (ou clique no atalho) |
| Poção | `Q`: recupera 40% da vida, recarga de 15 s |
| Pegar item ou falar com NPC | Clique nele, ou `E` para o mais próximo |
| Inventário, personagem, passivas, missões | `I`, `C`, `K`, `J` |
| Voltar à cidade | `R`, fora de combate, a cada 30 s |
| Chat | `Enter` para escrever; escolha Global, Grupo ou Sussurro |
| Grupo, troca, sussurro | Clique em outro jogador |
| Descartar item | Botão direito duas vezes no item |
| Fechar janelas | `Esc` |
| Trocar de zona | Ande até um portal roxo |

Passe o cursor sobre um atalho para ver custo, recarga, dano e efeitos.

## O que já funciona

**Fase 1:** contas, 11 classes, cidade isométrica, movimento sincronizado, progresso salvo.

**Fase 2:**
- As 66 habilidades, com custo, recarga, efeitos e invocações, calculadas no servidor.
- Dano com crítico, esquiva, bloqueio e resistências por tipo.
- Campos de Cinza, com 12 bandos de quatro tipos de inimigo, que perseguem, atacam e renascem.
- Morte: perde 10% do ouro e renasce em Brasalva com a vida cheia. A cidade é zona segura.
- Números de dano, barras de vida, efeitos, recargas e registro de combate.

**Fase 3:**
- Níveis 1 a 100, com 5 pontos de atributo e 1 de passiva por nível. Três ramos de passivas por classe.
- Itens Comuns, Mágicos, Raros, Lendários (com poder próprio) e de Conjunto, em 10 espaços de equipamento.
- Inventário de 40 espaços, com comparação entre a peça nova e a equipada.

**Fase 4:**
- Chat global, de grupo e sussurro. Grupos de até 4, com experiência e ouro divididos.
- Troca direta entre jogadores, com dupla confirmação, e leilão que paga mesmo com o vendedor fora do jogo.
- NPCs em Brasalva: Odila (loja), Bento (reparo e melhoria), Irmã Clara (cura e redistribuição de pontos), Capitão Amaro (missões), Tito (leilão) e Vésper (masmorras).

**Fase 5:**
- Zonas Brejo Fundo (níveis 6 a 13) e Geleira Alta (14 a 24), ligadas por portais.
- Masmorras sorteadas a cada descida, com sala de desafio e chefe, até 3 níveis acima do seu.
- Três chefes com golpes anunciados no chão, anéis de projéteis e capangas.
- Desgaste, reparo, melhoria, taxas do leilão e redistribuição tiram ouro de circulação.
