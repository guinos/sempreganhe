# Resultado da raspadinha após cadastro — Plano de implementação

> **Para agentes:** use `superpowers:executing-plans` para executar este plano tarefa a tarefa. Cada passo usa checkbox.

**Objetivo:** Só revelar o prêmio depois de concluir o cadastro nome/telefone, sem mudar a ordem raspagem → formulário.

**Arquitetura:** O endpoint de raspagem cria a participação e guarda o resultado no servidor, mas não o devolve. O endpoint de cadastro só revela descrição/tipo/pontos após sucesso. O endpoint de consulta continua retornando apenas status. A tela cliente mostra o formulário após raspar e o resultado após o POST de cadastro.

**Stack:** Next.js App Router 16.5.1, React, TypeScript, Drizzle, Vitest, pnpm.

**Especificação:** `docs/superpowers/specs/2026-12-11-points-result-after-registration-design.md`

## Restrições globais

- Preservar a ordem: raspar primeiro; informar nome e telefone depois; revelar somente após o cadastro bem-sucedido.
- Copy de pontos: “Você não ganhou o prêmio principal, mas acumulou X pontos. Consulte seu saldo”.
- O link para cadastro/login de conta usa `/customer` relativo ao domínio atual.
- Pontos entram no saldo e no ledger na transação de cadastro, sem aprovação do parceiro; prêmio principal continua com aprovação; teto de 100 permanece.
- Não adicionar migração nem dependência.

## Foco de revisão

- O resultado não aparece no DOM nem em respostas públicas antes do cadastro concluído.
- Resposta inválida/erro no cadastro mantém o resultado oculto e permite nova tentativa sem novo sorteio.
- Resultado de pontos usa a quantidade correta; o prêmio principal mantém descrição e CTA de resgate.
- Link de conta abre o domínio atual, não fixa domínio de staging em produção.
- Polling de status e estados resgatado/recusado continuam funcionando depois da revelação.

---

### Task 1: Fechar a revelação do resultado nos endpoints

**Arquivos:**
- Modificar: `src/lib/public-promotions.ts`
- Modificar: `src/app/api/public/promotions/[code]/route.ts`
- Modificar: `src/app/api/public/participations/[token]/route.ts`
- Criar testes de rota para as duas rotas públicas.

- [x] Adicionar teste RED: `POST` de raspagem retorna token/status sem descrição/tipo/pontos.
- [x] Adicionar teste RED: `GET` de status não retorna dados do prêmio.
- [x] Adicionar teste RED: `POST` de cadastro bem-sucedido retorna o resultado; incluir caso de pontos com a quantidade.
- [x] Implementar respostas mínimas mantendo erros, WhatsApp e escopo atuais.
- [x] Executar os testes focados e confirmar GREEN.

### Task 2: Mostrar cadastro após raspagem e prêmio após sucesso

**Arquivos:**
- Modificar: `src/app/(public)/p/[code]/public-scratch-card.tsx`
- Modificar: `src/app/(public)/p/[code]/public-scratch-card.module.css`

- [x] Alterar o estado da tela: após a resposta do scratch, mostrar nome/telefone; só mostrar resultado após resposta bem-sucedida do cadastro.
- [x] Em pontos, mostrar a frase aprovada e link acessível para `/customer`.
- [x] Em prêmio principal, manter descrição e link `/customer`, além do fluxo de WhatsApp/resgate existente.
- [x] Tratar erros/loading sem revelar o resultado nem permitir raspagens repetidas acidentais.
- [x] Executar os testes focados e revisar responsividade/acessibilidade manualmente pelo JSX/CSS.

### Task 3: Creditar pontos imediatamente após cadastro

**Arquivos:**
- Modificar: `src/lib/public-promotions.ts`
- Modificar: `src/app/api/public/participations/[token]/route.ts`
- Modificar testes de serviço e rota.

- [x] Adicionar teste RED provando que cadastro de prêmio em pontos soma saldo, cria ledger e conclui a participação.
- [x] Registrar no mesmo transaction o saldo disponível até 100, refletir o crédito efetivo na participação/ledger e manter o bloqueio de resgate pendente.
- [x] Preservar status de confirmação para prêmio principal.
- [x] Exibir pontos como creditados e não contá-los como prêmio resgatado/partner visitado.
- [x] Creditar só o espaço restante até 100; com saldo cheio, concluir com 0 pontos.

### Task 4: Verificar integração e preparar PR para staging

- [x] Rodar `pnpm check`.
- [x] Fazer três revisões locais: fluxo funcional/estados; exposição de dados nas APIs; acessibilidade/responsividade e regras de pontos.
- [x] Rever o diff, `git diff --check`, confirmar que `.vitest/` e segredos não foram incluídos.
- [ ] Commitar em branch de feature baseada na staging, push e abrir PR de destino `staging`.
- [ ] Aguardar checks e revisão final antes de integrar.
