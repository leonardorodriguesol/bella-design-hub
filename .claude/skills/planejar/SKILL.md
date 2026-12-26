---
name: planejar
description: Planeja uma mudança neste repositório e grava o plano em local/tarefas/, sem implementar. Use quando o usuário pedir para planejar, ou pedir uma mudança que não seja pequena e ainda não tenha plano.
argument-hint: o que você quer que seja feito
---
# Planejar

Não altere código. O único arquivo que você escreve é o plano, em `local/tarefas/<nome>.md`.

## 1. Classificar
Busque o mínimo para entender o pedido e diga o tamanho em uma linha, com o motivo.

| Tamanho | Quando |
|---|---|
| Pequena | Até 2 arquivos, sem decisão em aberto |
| Média | Um módulo, ou uma regra nova |
| Grande | Vários módulos, ou tela, API e banco juntos |

Banco, dinheiro, segurança ou contrato da API: no mínimo média. O usuário pode mudar o tamanho.
Pergunte só o que muda o resultado e não dá para descobrir no código.

## 2. Escrever o plano
- **Pequena:** não precisa de plano. Diga que pode ir direto com `/executar <pedido>` e pare.
- **Média:** escreva você mesmo, com uma ou duas partes.
- **Grande:** chame o `explorador`, se ainda não souber onde mexer, e depois o `planejador`, com o pedido, as decisões do usuário, o mapa e o caminho do arquivo.

O plano precisa ser entendido por quem não viu esta conversa. Formato:

```
# Título
Tamanho: média | grande
Branch: tipo/nome-curto
Objetivo em 2 linhas.
Fora do escopo: ...

## Parte 1: nome  [ ]
Critérios de aceite:
- dado X, quando Y, então Z
Arquivos: caminhos a alterar
Seguir o exemplo de: caminho
Riscos: ...
```

Branch: `feat/`, `fix/`, `refactor/`, `test/` ou `chore/`, com nome curto em minúsculas e hífens. Só defina o nome; quem cria é o `executar`.

## 3. Apresentar
Mostre um resumo curto: branch, partes, riscos e perguntas em aberto. Ajuste o arquivo conforme o usuário responder.
Termine com o comando `/executar <nome>` e sugira uma conversa nova, para não carregar este histórico. PARE: não implemente.
