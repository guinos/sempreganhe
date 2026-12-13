# Dados atuais no painel do cliente — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Após atualizar/recarregar a aba, o painel do cliente sempre consulta as participações e aprovações mais recentes.

**Architecture:** Manter a busca única já feita no carregamento. Solicitar `cache: "no-store"` no cliente e devolver o JSON autenticado com `Cache-Control: private, no-store`; nenhuma consulta em segundo plano.

**Tech Stack:** Next.js 16.5.1 Route Handler, React 19, TypeScript, Vitest, Fetch API.

**Spec:** `docs/superpowers/specs/2026-12-12-customer-dashboard-refresh-design.md`

## Global Constraints

- Usar pnpm; não adicionar dependências.
- Preservar autenticação e escopo atual do endpoint do dashboard.
- Não expor dados de clientes ou segredos em logs ou testes.
- Não alterar regras de cadastro, aprovação ou pontos.
- Não fazer polling ou consultas automáticas em background.

## Review Focus

- Resposta autenticada: verificar `Cache-Control: private, no-store` por teste do Route Handler.
- Navegador: verificar `cache: "no-store"` na busca feita no carregamento da página.
- Sem sessão: preservar 401 e não expor dados; conferir no teste de rota.
- Sem atualização automática: revisar que não foram adicionados timers/listeners ou consultas extras.
- Aprovação já registrada: manter a consulta de histórico existente sem filtros que ocultem participações aprovadas.

---

### Task 1: Tornar a busca do dashboard não-cacheável

**Files:**
- Test: `src/app/api/customer/dashboard/route.test.ts`
- Modify: `src/app/api/customer/dashboard/route.ts`
- Modify: `src/app/customer/page.tsx`

**Interfaces:**
- O GET do dashboard autenticado responderá com `Cache-Control: private, no-store` em sucesso e erros.
- `loadDashboard` usará `fetch("/api/customer/dashboard", { cache: "no-store" })` e continuará executando somente no carregamento existente.

- [x] **Step 1: Escrever teste falho para o cabeçalho de cache**
  - Mockar a sessão e o serviço do dashboard conforme o padrão dos testes de Route Handler.
  - Testar sucesso e 401, verificando status/conteúdo e `Cache-Control: private, no-store`.
- [x] **Step 2: Executar teste e confirmar falha esperada**
  - Run: `pnpm vitest run src/app/api/customer/dashboard/route.test.ts`
  - Expected: falha porque as respostas ainda não explicitam o cabeçalho.
- [x] **Step 3: Implementar cabeçalho `private, no-store` em todas as respostas**
  - Aplicar o cabeçalho às respostas de sucesso, não autorizado e erro interno.
- [x] **Step 4: Desabilitar cache na busca do cliente**
  - Passar `cache: "no-store"` no fetch que carrega `/api/customer/dashboard`, sem adicionar timers/listeners.
- [x] **Step 5: Rodar teste focado e validação do repositório**
  - Run: `pnpm vitest run src/app/api/customer/dashboard/route.test.ts`
  - Expected: ambos cenários passam.
  - Run: `pnpm check`
  - Expected: todos os testes, typecheck, lint e build concluem sem erros.
- [x] **Step 6: Revisar diff e registrar alteração**
  - Run: `git diff --check`
  - Confirmar que não há mudanças em banco, aprovação, cadastro, pontos ou polling; commitar a correção na branch isolada.
