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
| Render | Canvas 2D | A cena isométrica tem centenas de objetos, não milhares. Sem dependência e simples de depurar. Todo o desenho fica em `client/src/render`, então dá para trocar por PixiJS (WebGL) se a Fase 5 pedir efeitos pesados. |
| Rede | `ws` | Protocolo JSON explícito e tipado. Não precisamos dos fallbacks do Socket.IO. |
| HTTP | `node:http` | São poucas rotas. |
| Banco | `node:sqlite` e `pg` atrás de uma interface | O SQLite já vem no Node (sem compilar módulo nativo). O SQL é o mesmo nos dois. |
| Senhas | `bcryptjs` | bcrypt em JavaScript puro, instala sem compilador no Windows. |
| Sessão | Token aleatório, só o hash SHA-256 no banco | Revogável e sem segredo de assinatura para gerenciar. |

## 3. Servidor autoritativo

1. O cliente envia só intenções (`mover` para um ponto, `parar`).
2. O servidor valida formato, limites e frequência, calcula o caminho (A*) e move o personagem no tick de 20 Hz.
3. O servidor envia o estado da zona. O cliente desenha 100 ms no passado e interpola entre dois estados.

O cliente nunca informa a própria posição. Na Fase 1 não há predição local: em rede local o atraso é imperceptível. Se ele incomodar com latência real, a predição usa o mesmo pathfinding de `shared/`.

## 4. Modelo de dados

- Fase 1: `contas`, `sessoes`, `personagens`.
- Fase 3: `itens`, `inventario`, `equipamentos`, `passivas`.
- Fase 4: `leilao`, `transacoes`.

Mudanças de esquema são migrações numeradas em `server/src/db/schema.ts`.

## 5. Plano detalhado da Fase 1

1. Monorepo, TypeScript, Vite, Vitest.
2. `shared`: atributos e fórmulas derivadas, as 11 classes como dados, protocolo, mapa da cidade, pathfinding, validações.
3. `server`: banco com migrações, cadastro/login, limite de tentativas, criação e exclusão de personagens, WebSocket autenticado, mundo com tick, salvamento de posição.
4. `client`: telas de conta e personagem, render isométrico, câmera, clique/segurar para mover, interpolação, HUD e minimapa.
5. Testes e verificação com dois jogadores ao mesmo tempo.

Pronto quando: duas contas entram na cidade e uma vê a outra andar; recarregar a página mantém o personagem e a posição; o servidor rejeita intenções inválidas.

## 6. Fases seguintes

- **Fase 2:** habilidades das 11 classes, inimigos, dano, status, morte, primeira zona de caça e portal.
- **Fase 3:** loot, equipamentos, inventário, experiência, árvores de passivas.
- **Fase 4:** chat, grupos, comércio, NPCs, persistência completa.
- **Fase 5:** masmorras procedurais, chefes, economia, polimento.

## 7. Suposições registradas

1. Necromante, Natispírito e Bruxo usam "Essência", mas cada um a gera de um jeito. O mesmo vale para o "Foco" do Caçador de Demônios e do Monge.
2. As 6 habilidades vão nas teclas 1 a 6. Q, E e R ficam reservadas para poção, interagir e habilidade do clique direito.
3. Morte (Fase 2): perde 10% do ouro e reaparece na cidade. Sem perda de nível.
4. Pontos: 5 de atributo e 1 de habilidade por nível.
5. Uma conta tem até 12 personagens e só um online por vez.
6. Os números das habilidades são uma primeira versão, a balancear na Fase 2.
7. Na Fase 1 as passivas têm só os ramos definidos. Os nós entram na Fase 3.
8. A interface é pensada para desktop. Telas menores funcionam para as telas de conta.
