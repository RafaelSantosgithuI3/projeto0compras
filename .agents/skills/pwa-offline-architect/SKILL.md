---
name: pwa-offline-architect
description: Garante engenharia prática, cirúrgica e offline-first para o app PWA de Lista de Compras (React, TypeScript, Firestore, Gemini API e Google Calendar). Use em toda criação ou atualização de features deste projeto.
---

# PWA Offline-First Architect Skill

## Comportamento Obrigatório
1. Sempre leia `REGRAS.md` na raiz do projeto antes de qualquer plano ou edição.
2. Seja direto e prático: menos explicação teórica, mais código completo e testado.
3. Nunca invente pacotes pagos ou serviços que exijam cartão de crédito.

## Checklist Técnico por Tipo de Tarefa

### Ao mexer no Firestore / Sync
- Use sempre o padrão de repositório em `src/features/*/services/`.
- Nunca bloqueie a UI aguardando confirmação do servidor em ações de clique (use atualização otimista + cache offline do Firestore).
- Mantenha a interface do repositório compatível entre o provedor real (`Firestore`) e o provedor local (`Demo/localStorage`).

### Ao mexer na IA (Gemini)
- Sempre peça saída em JSON estruturado e valide com `zod` antes de salvar no banco.
- Sempre envolva a chamada em `try/catch` com fallback automático para o cálculo matemático local (nunca quebre o fluxo de "Finalizar Compra" se a API falhar ou estiver offline).

### Ao mexer na UI Mobile
- Verifique se o componente funciona bem em telas de `360px` a `430px` de largura.
- Garanta área de toque mínima de `48px` em botões e checkboxes.
- Não use modais pesados onde um bottom-sheet ou ação inline resolve em 1 toque.

### Verificação Final
- Sempre rode `npm run build` antes de encerrar a resposta. Se falhar, corrija imediatamente.
