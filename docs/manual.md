# Manual do Bella Design Hub

O Bella Design Hub organiza o dia a dia da marcenaria: clientes, pedidos, ordens de serviço, produção, despesas e o resultado do mês. Ele funciona sem internet, e tudo o que você cadastra fica guardado no seu computador.

- [Instalar e abrir](#instalar-e-abrir)
- [Trazer os dados do sistema antigo](#trazer-os-dados-do-sistema-antigo)
- [Primeiros passos](#primeiros-passos)
- [Início](#início)
- [Clientes](#clientes)
- [Pedidos](#pedidos)
- [Ordens de serviço](#ordens-de-serviço)
- [Plano do dia](#plano-do-dia)
- [Produtos](#produtos)
- [Despesas](#despesas)
- [Financeiro](#financeiro)
- [Cópia de segurança](#cópia-de-segurança)
- [Problemas comuns](#problemas-comuns)

## Instalar e abrir

1. Dê dois cliques no arquivo do instalador, que se chama **Bella-Design-Hub-Setup**.
2. O Windows pode mostrar um aviso azul dizendo que protegeu o computador. Isso acontece porque o programa não tem assinatura digital. Se você recebeu o instalador de quem cuida do sistema, clique em **Mais informações** e em **Executar assim mesmo**.
3. Aguarde. A instalação não faz perguntas.

Depois, abra pelo ícone **Bella Design Hub** na área de trabalho ou no menu Iniciar.

### Atualizar o programa

Quando sai uma versão nova, aparece um aviso colorido no menu da esquerda, em cima de **Backup**. É preciso ter internet para ver o aviso e baixar.

1. Clique em **Atualizar** e espere baixar. Você pode continuar trabalhando.
2. Quando terminar, salve o que estiver fazendo e clique em **Reiniciar e atualizar**.
3. O programa fecha, atualiza e abre de novo. Seus cadastros continuam no lugar.

Se o aviso disser que não foi possível baixar, confira a internet e clique em **Tentar de novo**. Se não funcionar, peça o instalador novo a quem cuida do sistema, feche o programa e abra o instalador.

## Trazer os dados do sistema antigo

Só para quem já usava o sistema antigo, aquele que abria no navegador. Se você está começando agora, vá para [Primeiros passos](#primeiros-passos).

> **Atenção:** faça isto antes de cadastrar qualquer coisa no programa novo. A última etapa substitui tudo o que já estiver nele.

São três etapas: você tira os dados do sistema antigo, quem cuida do sistema converte o arquivo, e você abre o resultado no programa novo.

### Etapa 1: Tirar os dados do sistema antigo

Faça no notebook onde o sistema antigo está instalado. Nada é apagado nem alterado nele.

Antes, confira se o **Docker Desktop** está aberto e se o sistema antigo abre no navegador. Se não abrir, a etapa não funciona.

1. Pare de cadastrar no sistema antigo. O que for cadastrado depois não vem junto.
2. Peça a quem cuida do sistema o arquivo **exportar-antigo.sql** e salve na pasta **Downloads**.
3. Abra o menu Iniciar, digite **cmd** e abra o **Prompt de Comando**.
4. Copie esta linha, cole na janela preta e aperte Enter: `cd /d "%USERPROFILE%\Downloads"`
5. Faça o mesmo com esta: `docker exec -i postgres psql -U postgres -d bella_design_hub -qAtX -v ON_ERROR_STOP=1 < exportar-antigo.sql > dados.json`
6. Espere a janela aceitar digitação de novo. O arquivo **dados.json** aparece em **Downloads**.

Se aparecer uma mensagem de erro, ou se o arquivo ficar com 0 KB, pare e mande uma foto da janela para quem cuida do sistema.

### Etapa 2: Enviar para a conversão

Envie o **dados.json** para quem cuida do sistema. Ele tem os dados dos seus clientes: mande só para essa pessoa, em particular.

Você vai receber de volta o arquivo **importado.db** e, se houver, uma lista de ordens de serviço para conferir.

### Etapa 3: Abrir no programa novo

1. No programa novo, clique em **Backup** e em **Restaurar backup**.
2. Escolha o arquivo **importado.db**.
3. Leia o aviso e clique em **Restaurar**. O programa fecha e abre de novo, já com os seus dados.
4. Confira alguns clientes, pedidos e despesas com o sistema antigo.
5. Se você recebeu uma lista de ordens de serviço, abra cada uma em **Editar**, corrija os **Serviços extras** e clique em **Salvar alterações**.

Não desinstale o sistema antigo nem o Docker Desktop, e não apague nada dentro dele, até ter certeza de que está tudo certo. Depois de conferir, apague o **dados.json** e o **importado.db**, inclusive da conversa em que foram enviados.

## Primeiros passos

O menu fica à esquerda da tela, dividido em **Vendas**, **Oficina** e **Dinheiro**. Para ter mais espaço, clique em **Recolher menu**, no canto de baixo: ficam só os ícones, e o nome aparece ao passar o mouse.

A ordem que funciona melhor para começar é esta:

1. Em **Clientes**, cadastre quem está comprando.
2. Em **Produtos**, cadastre os produtos que você fabrica, com as peças de cada um. Esse passo é opcional, mas preenche o preço sozinho no pedido e calcula as peças do dia.
3. Em **Pedidos**, registre a venda.
4. Em **Plano do dia**, coloque os produtos na data em que serão fabricados.
5. Em **Ordens de serviço**, gere e imprima o documento da entrega ou instalação.
6. Quando entregar, volte em **Pedidos** e mude o status para **Entregue**. Só assim a venda entra no **Financeiro**.
7. Em **Despesas**, registre os gastos.

Os campos com asterisco (*) são obrigatórios. Passe o mouse sobre os botões da coluna **Ações** para ver o nome de cada um.

Este manual fica em **Ajuda**, no canto de baixo do menu, ou na tecla F1. Para aumentar ou diminuir as letras, use Ctrl e + ou Ctrl e -.

## Início

É a primeira tela do programa, com o trabalho do dia.

- **Atalhos:** abrem um pedido novo, uma despesa nova ou a impressão do plano de hoje. O de imprimir só aparece quando há algo planejado.
- **Contagens:** mostram quantos pedidos estão pendentes, em produção, enviados e atrasados. Clique em uma para ver a lista.
- **Próximas entregas:** os cinco pedidos em aberto com a data de entrega mais próxima. Os atrasados vêm primeiro. Pedido sem data de entrega não aparece aqui.
- **Ordem de serviço:** mostra **Pronta** ou **Gerar agora**, que já abre a OS com o pedido escolhido.
- **Hoje na oficina:** os produtos do plano de hoje e quantas peças separar.

Enquanto não houver nenhum pedido, a tela mostra **Comece por aqui**, com os três primeiros passos.

## Clientes

### Cadastrar

1. Clique em **Novo cliente**.
2. Preencha o nome. E-mail, telefone e endereço são opcionais, mas saem impressos na ordem de serviço.
3. Clique em **Salvar cliente**.

### Encontrar, corrigir e excluir

- Para encontrar, digite parte do nome em **Buscar por nome**.
- Para corrigir, clique em **Editar** na linha do cliente.
- Para excluir, clique em **Mais opções** (os três pontos) e em **Excluir**. Um cliente que tem pedido ou ordem de serviço não pode ser excluído.

## Pedidos

### Criar um pedido

1. Clique em **Novo pedido** e escolha o cliente.
2. Informe a **Data de entrega**. Ela é opcional, mas sem ela o sistema não avisa sobre atraso.
3. Em **Itens**, escolha um produto do catálogo: a descrição e o preço são preenchidos, e você pode mudar os dois. Para algo que não está no catálogo, deixe em **Item avulso** e escreva a descrição.
4. Informe a quantidade e o valor de cada unidade.
5. Para incluir mais itens, clique em **+ Adicionar item**.
6. Clique em **Salvar pedido**.

O sistema cria o código do pedido e calcula o total.

### Acompanhar o andamento

Todo pedido começa como **Pendente**. Para mudar, clique em **Editar**, escolha o **Status** e salve.

| Status | Quando usar |
|---|---|
| Pendente | O pedido foi feito, mas a produção não começou |
| Produção | Está sendo fabricado |
| Enviado | Saiu para entrega |
| Entregue | O cliente recebeu. A venda entra no Financeiro |
| Cancelado | O cliente desistiu. Não entra no Financeiro |

O pedido aparece como **Atrasado** a partir do dia seguinte à data de entrega, se ainda não foi entregue nem cancelado. Você não escolhe esse status: ele some quando o pedido é entregue ou quando você muda a data.

### Encontrar e conferir

- As abas separam os pedidos por status, e o número ao lado mostra quantos há em cada uma. Um pedido atrasado aparece na aba do status dele e também em **Atrasados**.
- Para encontrar um pedido, digite o nome do cliente ou o código em **Buscar cliente ou código**. A busca vale dentro da aba escolhida.
- Clique no nome do cliente para ver os itens, as datas, o telefone e o andamento. Ali também dá para gerar a ordem de serviço.

### Corrigir e excluir

- Em **Editar**, dá para mudar a data, o status e os itens. O cliente não pode ser trocado: se foi escolhido errado, exclua o pedido e crie outro.
- Para excluir, clique em **Mais opções** (os três pontos) e em **Excluir**. Um pedido que tem ordem de serviço não pode ser excluído. Exclua a ordem de serviço primeiro.

## Ordens de serviço

A ordem de serviço, ou OS, é o documento que acompanha a entrega ou a instalação. Ela sempre parte de um pedido.

### Gerar

O jeito mais rápido é abrir o pedido, em **Pedidos**, e clicar em **Gerar ordem de serviço**: o cliente e o pedido já vêm escolhidos. Se o pedido já tem uma OS, o botão muda para **Ver ordens de serviço**.

Pela tela **Ordens de serviço**:

1. Clique em **Nova ordem de serviço**.
2. Escolha o cliente e depois o pedido.
3. Confira a **Data de execução** e, se quiser, informe o responsável e as observações.
4. Em **Serviços extras**, clique em **Adicionar serviço** para incluir uma taxa de entrega, por exemplo.
5. Clique em **Gerar OS**.

Os produtos do pedido entram sozinhos na OS.

> **Atenção:** os serviços extras entram no Financeiro quando o pedido é entregue. Não repita o mesmo valor como item do pedido nem em outra OS do mesmo pedido, senão ele conta duas vezes.

### Imprimir

1. Clique em **Imprimir** na linha da OS.
2. Escolha a impressora e confirme.

Saem duas vias iguais, uma para o cliente e outra para a marcenaria, com linha de corte e espaço para assinatura. Se houver muitos itens, a impressão continua em outra página.

### Encontrar, corrigir e excluir

- Para encontrar, digite o nome do cliente ou o código do pedido em **Buscar cliente ou pedido**.
- Para ver os itens e as observações, clique no nome do cliente.
- Para corrigir, clique em **Editar** na linha da OS.
- Para excluir, clique em **Mais opções** (os três pontos) e em **Excluir**.

### Se o pedido mudou depois

A OS guarda os itens como estavam quando foi gerada. Se você alterou o pedido, abra a OS em **Editar** e clique em **Salvar alterações** para trazer os itens e preços atuais.

## Plano do dia

### Planejar o dia

1. Escolha a data no alto da tela. As setas mudam um dia, e **Hoje** volta para a data de hoje.
2. Em **Adicionar ao plano**, escolha o produto e a quantidade.
3. Clique em **Adicionar**.

O sistema calcula as peças necessárias e mostra a soma do dia em **Peças para separar**. Se você adicionar o mesmo produto de novo no mesmo dia, as quantidades são somadas.

- Clique em **Ver peças** para conferir só as peças de um produto.
- Para tirar um produto do dia, clique em **Remover do plano**. Para diminuir a quantidade, remova e adicione de novo com o número certo.
- Para consultar outro dia, mude a data.

### Imprimir o plano

Clique em **Imprimir plano**. A folha traz os produtos do dia e a **Lista total de peças**, que soma as peças iguais. Peças com o mesmo nome e medidas diferentes ficam separadas.

## Produtos

É o catálogo do que você fabrica, com o preço e as peças de cada produto.

### Cadastrar um produto

1. Clique em **Novo produto**.
2. Informe o nome e o **Preço padrão**, que será sugerido nos pedidos.
3. Em **Peças**, informe o nome, as medidas e a quantidade de cada peça **para fabricar uma unidade**. É preciso ter pelo menos uma peça.
4. Clique em **Salvar produto**.

### Encontrar, corrigir e excluir

- Para encontrar, digite parte do nome em **Buscar produto**.
- Para ver as peças, clique no número da coluna **Peças**.
- Para corrigir, clique em **Editar produto** na linha dele.
- Para excluir, clique em **Mais opções** (os três pontos) e em **Remover produto**. Um produto que está em algum plano do dia não pode ser removido.
- **Parou de vender um produto?** Edite e desmarque **Produto ativo para novos pedidos**. Ele aparece como **Inativo** e some da lista ao criar pedidos. Os pedidos antigos continuam como estavam.

## Despesas

1. Clique em **Nova despesa**.
2. Informe a descrição, o valor, a categoria e a data. A data define em que mês a despesa entra no Financeiro.
3. Clique em **Salvar despesa**.

As categorias são Materiais, Mão de obra, Logística, Utilidades e Outros.

A tela mostra um mês por vez. Use as setas para mudar de mês, ou clique no calendário para ir direto a outro. Em **Todas as categorias**, escolha uma para ver só ela; o total acompanha o filtro. Para excluir uma despesa, clique em **Mais opções** (os três pontos) e em **Excluir**. Se uma despesa não aparece, confira se o mês está certo.

## Financeiro

Escolha o mês, pelas setas ou pelo calendário, para ver o **Resultado**: o faturamento menos as despesas. Ele fica verde quando sobra e vermelho quando falta.

- **Faturamento:** soma dos pedidos com status **Entregue** e dos serviços extras das ordens de serviço deles. Vale o mês da **Data de entrega** do pedido. Se ele não tiver data de entrega, vale o dia em que foi criado.
- **Despesas:** soma das despesas com data naquele mês.

Embaixo, **Pedidos que entraram no mês** mostra de onde veio o faturamento. O total de cada pedido já inclui os serviços extras, e a linha diz quanto é deles. **Despesas por categoria** mostra em que você gastou.

> **Dica:** se a entrega aconteceu em um mês diferente do combinado, corrija a **Data de entrega** ao marcar o pedido como Entregue. Assim a venda entra no mês certo.

O Financeiro não controla parcelas nem se o cliente já pagou.

## Cópia de segurança

Seus dados ficam só neste computador. Se ele estragar ou for roubado, sem uma cópia guardada em outro lugar tudo se perde.

O programa faz uma cópia por dia sozinho e guarda as 7 mais novas, mas elas ficam **no mesmo computador**. Por isso, exporte uma cópia toda semana.

### Exportar uma cópia

1. No menu da esquerda, clique em **Backup**, no canto de baixo, e em **Exportar backup**.
2. Escolha um pendrive ou uma pasta que vá para a nuvem e salve.

> **Atenção:** o arquivo tem os dados dos seus clientes e não tem senha. Guarde em um lugar seguro e não envie para outras pessoas.

### Voltar uma cópia

Voltar uma cópia **substitui tudo** o que está no programa pelo que havia no dia em que ela foi feita.

1. Clique em **Backup** e em **Restaurar backup**.
2. Escolha o arquivo. A janela já abre na pasta das cópias automáticas.
3. Leia o aviso e clique em **Restaurar**. O programa fecha e abre de novo.

Se você se arrepender, repita os passos e escolha o arquivo mais novo com nome começando em **antes-de-restaurar**. Ele guarda o que havia no programa antes da troca.

### Proteger os dados dos clientes

O programa não tem senha: quem usa o seu usuário do Windows vê tudo. Para proteger nomes, telefones e endereços:

- **Senha no Windows:** use uma senha ou PIN e bloqueie a tela ao sair, com as teclas **Windows** e **L**.
- **Disco protegido:** ligue a **Criptografia do dispositivo** ou o **BitLocker**, nas configurações do Windows. Se o computador for roubado, ninguém lê os arquivos. Guarde a chave de recuperação fora do computador: sem ela, você também pode perder o acesso.
- **Pasta na nuvem:** não compartilhe com outras pessoas a pasta onde guarda as cópias.

Se um cliente pedir para apagar os dados dele, exclua o cadastro no programa. Ele ainda aparece nas cópias feitas antes, tanto nas automáticas quanto nas que você exportou. Apague as exportadas antigas e exporte uma nova. Para as automáticas, peça ajuda a quem cuida do sistema.

### Trocar de computador

1. No computador antigo, exporte uma cópia para um pendrive.
2. No computador novo, instale o programa, na mesma versão ou em uma mais nova.
3. No computador novo, restaure a cópia do pendrive.

Depois disso, use só o computador novo. Os dois não conversam entre si: o que for cadastrado em um não aparece no outro.

## Problemas comuns

### Não consigo excluir

O sistema não deixa excluir algo que está sendo usado, e a mensagem diz o motivo:

- cliente com pedido ou ordem de serviço
- pedido com ordem de serviço
- produto em algum plano do dia

Se quiser mesmo excluir, apague antes o que está ligado a ele.

### Uma venda não aparece no Financeiro

Confira se o pedido está como **Entregue** e se a **Data de entrega** é do mês que você está vendo.

### Apareceu "O banco de dados está danificado"

Não reinstale o programa: isso não resolve. Clique em **Restaurar backup...** e escolha a cópia mais nova. Se não der certo, clique em **Fechar** e peça ajuda a quem cuida do sistema. O arquivo danificado não é apagado.

### Apareceu outro erro, ou o programa não abre

Feche e abra de novo. Se continuar, anote a mensagem e peça ajuda a quem cuida do sistema. A mensagem mostra onde está o arquivo de log, que ajuda a descobrir a causa.

### Desinstalei o programa. Perdi tudo?

Não. Os dados continuam no computador. Instale de novo com o mesmo usuário do Windows, e eles aparecem.
