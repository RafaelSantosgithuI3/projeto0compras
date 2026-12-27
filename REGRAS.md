# REGRAS.md — Contrato de Engenharia do Projeto

Este arquivo define regras obrigatórias para qualquer alteração neste repositório. Leia-o antes de planejar ou editar qualquer código.

## 1. Regra de Ouro (Não quebrar o que funciona)
- **Alterações Cirúrgicas:** Modifique apenas os arquivos estritamente necessários para a tarefa solicitada. Nunca refatore módulos não relacionados sem autorização explícita.
- **Preservação de Funcionalidades:** Antes de alterar um componente ou hook existente, verifique todos os pontos onde ele é importado. Não remova props, estados ou comportamentos já existentes.
- **Sem "Melhorias" Não Solicitadas:** Não troque bibliotecas, não mude a paleta de cores (`#212121`, `#3c3c3c`, `#10b981`) e não altere a estrutura de pastas por conta própria.

## 2. Invariantes Arquiteturais
- **Offline-First Obrigatório:** Nenhuma ação principal (marcar item, adicionar item, finalizar compra) pode travar ou falhar se o usuário estiver sem internet no supermercado. Toda escrita no Firestore deve contar com persistência local ativa e UI otimista.
- **Modo Demo Sempre Funcional:** Qualquer nova feature que dependa de Firebase, Gemini API ou Google Calendar DEVE ter fallback funcionando no Modo Demo (`src/demo/`) caso as variáveis de ambiente não estejam presentes.
- **Separação de Camadas:** Componentes React (`.tsx`) não devem importar `firebase/firestore` ou `@google/generative-ai` diretamente. Toda comunicação externa deve ficar isolada na camada de serviços/repositórios dentro da respectiva feature (`src/features/<dominio>/services/`).
- **Tipagem Estrita:** Proibido usar `any`. Todos os dados vindos de APIs externas (Gemini, Google Calendar) ou formulários devem ser validados com `zod`.

## 3. Protocolo de Execução para Atualizações
1. **Diagnóstico:** Liste quais arquivos serão tocados e o porquê em no máximo 5 linhas antes de editar.
2. **Implementação:** Faça a mudança mínima necessária mantendo o padrão de código existente.
3. **Validação Obrigatória:** Após editar, execute `npm run build` (e `tsc --noEmit`). Não considere a tarefa concluída se houver erros de TypeScript ou falha no build do PWA.
4. **Relatório Curto:** Ao finalizar, informe exatamente o que foi alterado e confirme que o build passou.
