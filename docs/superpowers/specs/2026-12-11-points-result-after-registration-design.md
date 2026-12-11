# Resultado da raspadinha após cadastro

## Objetivo

Manter a raspagem antes do formulário, mas só revelar o prêmio depois que o cliente informar nome e telefone. Após o cadastro da participação, mostrar o resultado e um link para criar/acessar a conta do cliente.

## Fluxo aprovado

1. O cliente abre a promoção e raspa normalmente.
2. O servidor sorteia e grava a participação, mas a resposta pública contém apenas token e status — nunca descrição ou tipo do prêmio.
3. A tela solicita nome e telefone. Em caso de erro no cadastro, o resultado continua oculto e o formulário permanece disponível para nova tentativa.
4. Depois que o cadastro é concluído, a API retorna os dados do resultado e a tela o revela. Se o resultado for pontos, o saldo disponível e o ledger são atualizados na mesma transação do cadastro, sem aprovação do parceiro; a participação fica concluída. Se o prêmio exceder o espaço restante até 100 pontos, só o espaço disponível é creditado; descrição e quantidade da participação refletem o crédito efetivo. Se o saldo já for 100, o cadastro conclui com 0 pontos creditados. Prêmios principais continuam aguardando confirmação do parceiro.
5. Para uma participação de pontos, exibir exatamente: **“Você não ganhou o prêmio principal, mas acumulou X pontos. Consulte seu saldo”**, com link para `/customer`.
6. Para prêmio principal, exibir o prêmio e o mesmo link de criação/acesso à conta.

## Regras preservadas

- Pontos são creditados imediatamente após o cadastro, sem aprovação do parceiro; créditos são limitados ao espaço disponível até 100, e a participação/ledger refletem a quantidade efetivamente creditada.
- O cadastro de participação permanece com nome e telefone; não será exigida a criação de conta como condição para raspar.
- Resgate pendente impede novo cadastro com pontos até sua resolução; aprovação/resgate de prêmio principal, limites por cliente, teto de 100 pontos e escopo por parceiro permanecem inalterados.
- Participações de pontos concluídas aparecem como pontos creditados nos painéis; não contam como prêmio resgatado nem partner visitado.
- O link usa o caminho relativo `/customer`, para abrir o domínio do ambiente atual em staging e produção.
- Nenhuma migração de banco é necessária.

## Contrato público

- `POST /api/public/promotions/[code]`: cria/sorteia a participação e retorna apenas `publicToken` e `status` (mais estado operacional não sensível); não retorna `prizeDescription`, `rewardType` ou `pointsAwarded`.
- `GET /api/public/participations/[token]`: continua servindo o polling de status e não retorna dados do prêmio.
- `POST /api/public/participations/[token]`: após validar e concluir o cadastro, retorna descrição/tipo/quantidade de pontos e dados de WhatsApp necessários à apresentação do resultado.

## Fora de escopo

- Autenticar o cliente ou obrigá-lo a criar conta antes de raspar.
- Alterar aprovação do prêmio principal ou regras além do crédito imediato de pontos no cadastro.
- Mudar textos de resultado além da mensagem de pontos aprovada.
