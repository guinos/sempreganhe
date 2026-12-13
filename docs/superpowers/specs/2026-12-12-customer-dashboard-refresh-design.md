# Dados atuais no painel do cliente — design

## Intent

Fazer com que a atualização/reabertura da aba do painel do cliente consulte a versão atual do histórico após aprovação pelo parceiro, sem buscas automáticas em segundo plano.

## Goals

- Executar a consulta existente no carregamento da página sem reutilizar uma resposta HTTP armazenada em cache.
- Marcar a resposta do endpoint autenticado como `private, no-store`.
- Manter exatamente uma consulta por carregamento; não adicionar polling, listeners, botão manual ou consultas em background.

## Approaches

- **Somente atualizar/recarregar a aba (escolhida pelo usuário):** manter uma busca no carregamento e desabilitar cache no cliente e na resposta privada; não gera tráfego adicional.
- **Atualização automática periódica:** atualizaria uma página aberta sem ação do cliente, mas faria consultas em background; o usuário explicitamente preferiu não usar esse comportamento.

## Behavior and constraints

O cliente verá o estado mais recente após atualizar/recarregar a aba. A autenticação, consulta do dashboard, associação de conta e regras de aprovação permanecem inalteradas. A resposta contém dados pessoais e deve ser explicitamente `private, no-store`; nenhum dado de cliente ou segredo será exibido em logs/testes.
