---
name: executar
description: Implementa um plano de local/tarefas/ ou uma mudança pequena, com verificação e revisão. Use somente quando o usuário pedir para executar um plano ou fizer um pedido pequeno e claro.
argument-hint: nome do plano, ou um pedido pequeno
---
# Executar

## 1. Escolher o que fazer
- **Nome de um plano:** leia `local/tarefas/<nome>.md`. O pedido de execução é a aprovação do plano.
- **Sem argumento:** use o plano com partes pendentes. Se houver mais de um, liste e pergunte.
- **Pedido sem plano:** faça só se for pequeno, ou seja, até 2 arquivos, sem decisão em aberto e sem mexer em banco, dinheiro, segurança ou contrato da API. Senão, indique `/planejar <pedido>` e pare.

Se o plano tiver pergunta em aberto ou não bater mais com o código, pare e explique.
Comece pela primeira parte sem `[x]`.

## 2. Preparar a branch
Nunca implemente na `main`: push nela publica as imagens Docker.
1. Rode `git status --short --branch`.
2. **Já está na branch do plano:** continue nela. Mudanças sem commit são das partes anteriores.
3. **A branch do plano já existe:** `git switch <branch>`.
4. **Não existe:** `git fetch origin` e `git switch -c <branch> --no-track origin/main`.

Nos casos 3 e 4, se houver mudanças sem commit, pare e pergunte o que fazer com elas. Nunca descarte nem guarde em stash por conta própria.
Pedido pequeno sem plano: crie o nome no padrão `tipo/nome-curto`. Se já estiver em uma branch que não é a `main`, pergunte se é para continuar nela.

## 3. Implementar
Cada subagente relê o projeto do zero e custa caro. Use só os indicados.

**Pequena:** faça a mudança, com teste se houver comportamento novo, e rode `node scripts/verificar.mjs`.

**Média:** implemente você mesmo cada parte, com testes, e rode o script. No fim, chame o `revisor` com o caminho do plano e os arquivos alterados.

**Grande:** para cada parte, uma por vez: `testador` → `desenvolvedor` → `node scripts/verificar.mjs` → `revisor`.
- Passe só o caminho do plano e o número da parte; ao revisor, também os arquivos alterados.
- Pule o `testador` quando a parte não tiver comportamento testável.

Chame o `revisor` com `model: opus` só em partes que mexem com dinheiro, segurança ou dados existentes.
Marque `[x]` na parte somente depois de verificada e aprovada.

## 4. Corrigir
Falha do script ou do revisor volta para quem implementou, com o erro exato. No máximo 2 correções por parte; depois disso, pare e explique ao usuário.

## 5. Entregar
Resuma em poucas linhas: branch, o que mudou, resultado do script, o que ficou NÃO VERIFICADO, parecer do revisor e como testar na tela. Sem commit.
