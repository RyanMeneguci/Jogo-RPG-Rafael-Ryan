# Vigília das Cinzas

ARPG online de navegador, isométrico, com servidor autoritativo. Estado atual: **Fase 1 (Fundação)**.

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
| `shared/` | Protocolo, fórmulas, 11 classes, mapa, pathfinding, validações |
| `server/` | API HTTP, WebSocket, mundo autoritativo, banco |
| `client/` | Telas, render isométrico em Canvas 2D, HUD |
| `docs/` | [Arquitetura, plano e suposições](docs/ARQUITETURA.md) |

## Controles

Clique para mover. Segure o botão esquerdo para continuar andando.

## O que a Fase 1 entrega

- Cadastro e login com bcrypt, sessão revogável e limite de tentativas.
- Criação e exclusão de personagens com as 11 classes (atributos, recurso, 6 habilidades, ramos de passivas, equipamentos permitidos).
- Cidade isométrica com colisão, minimapa e HUD.
- Movimento calculado no servidor e sincronizado entre jogadores.
- Posição salva ao sair e a cada 10 segundos.

Ainda não funcionam: habilidades, inimigos, itens, chat e NPCs (fases 2 a 5).
