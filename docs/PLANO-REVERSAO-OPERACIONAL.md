# Plano de reversão operacional — Amar Angola

Estado: minuta para homologação restrita, não autoriza publicação nem mudança de configuração. Revisão de referência em 02/01/2027.

## Referência e candidato de continuidade de preview

| Papel | Commit | Evidência |
| --- | --- | --- |
| Referência | `4304bea60f4e9e1b8fa2894091171b72e9f76883` | Vercel READY, 249/249 testes, sem falhas |
| Candidato anterior | `afa2faea9249f17967471cc1c0c94b003025f98f` | Vercel READY, versão anterior ao script de cópia independente |

A comparação Git entre ambos aponta alterações apenas em documentação de backup, script de cópia, testes e comando de testes no package.json. Nenhuma mudança em código de runtime, API, frontend, schema SQL, dependências ou vercel.json nesse intervalo. Isso indica compatibilidade de código, não prova compatibilidade de configuração capturada em cada deployment, atualizações posteriores do banco, nem autenticação de ponta a ponta. O candidato anterior não é designado como rollback de produção.

## Pré-condições de liberação

- Verificar proteção efetiva da branch de produção/ruleset, revisão obrigatória e bloqueio de push direto ou force-push; confirmar permissões do responsável. Não alterar a visibilidade do repositório por inferência.
- Confirmar ambiente e SHA, build, 12/12 funções, proteção de preview e domínios/aliases. Inventariar versões antigas e compartilhamentos, avaliar retirada autorizada; não apagar automaticamente.
- Conferir escopos e validade das variáveis necessárias sem ler/imprimir segredos. Separar autenticação e dados de teste de produção; não permitir que previews históricos tenham acesso de escrita à futura operação real. Resolver a segregação com estratégia compatível com o plano gratuito e autorização, sem reset de credenciais ou contratação automática.
- Guardar backup recente do banco e Storage, manifesto, segunda cópia independente criptografada e evidências de restauração. Realizar nova captura antes de mudança.
- Confirmar controles de privacidade, autorização institucional e aceite explícito. MFA, Pix, contador e galeria pública permanecem bloqueados.
- Não criar produção ou promover preview como parte do ensaio. Antes da primeira publicação, validar as configurações do ambiente de produção separadamente; não assumir que um preview aprovado valida produção.

## Fluxos de resposta

### A. Falha de interface ou código sem alteração de dados
1. Suspender uso/mutações pelo operador, registrar hora UTC, commit, ambiente e sintoma sem dados pessoais.
2. Checar logs e saúde dos serviços; distinguir mudança de código de falha externa. Preservar versão atual e evidências.
3. Conferir candidato protegido e compatibilidade com schema, credenciais e controles atuais. Executar testes de leitura/rotas protegidas em preview primeiro. Se a falha for exclusivamente de UI, e não houver risco de segurança ou incompatibilidade, usar temporariamente o preview protegido anterior mediante autorização de operação. Não criar alias público nem promover.
4. Corrigir no branch de homologação, criar novo preview protegido, executar build e testes e validar com operador. Retomar mutações após aceite.

### B. Inconsistência de dados, suspeita de vazamento ou corrupção
1. Interromper mutações; preservar evidências e trilha de auditoria, sem exclusões, sem sobrescrever dados reais.
2. Identificar escopo, verificar integridade somente leitura e registrar o incidente em canal privado.
3. Recuperar em laboratório isolado seguindo [Backup e recuperação](BACKUP-RECUPERACAO.md) e [Restauração da galeria](RESTAURACAO-GALERIA.md). Comparar manifestos, RLS, ACL, funções, trilhas, caminhos de objetos e totais; invalidar sessões apenas no destino recuperado. Se houver suspeita de credenciais expostas, definir rotação coordenada e revogação sem copiar segredos para logs.
4. Planejar reconciliação de mutações posteriores ao backup. Restauração do banco ou Storage ativo é operação separada, com aprovação explícita, plano de perda de dados e evidência de ensaio. Nunca reverter automaticamente o banco junto com um deployment.

### C. Indisponibilidade de provedor
1. Diagnosticar Supabase, Redis e Vercel; manter falha fechada nas APIs administrativas.
2. Não desligar rate limit, autenticação, TLS ou RLS para recuperar disponibilidade.
3. Retomar apenas após verificar saúde dos serviços e leitura autorizada. Não recriar dados fictícios ou reexecutar mutações sem confirmar idempotência.

### D. Primeira publicação futura
Apenas após autorização e pré-condições satisfeitas: preparar ambiente de produção, validar controles e versão correspondente às variáveis reais; usar estratégia de publicação compatível com recursos do plano vigente. Se não existir versão de produção anterior validada, não há rollback de produção pronto: interromper exposição e corrigir em ambiente protegido. Um preview antigo não é substituto de rollback de produção. Preservar domínio/aliases e configuração anterior de modo privado. A aprovação de rollback futuro não equivale à autorização desta minuta.

## Evidência do ensaio atual
Revisão somente leitura: comparação de commits, estados de deployments, proteção, escopos de configuração (sem revelar valores sensíveis), aliases, domínios e janela recente de logs. Não foi realizado rollback efetivo, promoção, alteração de credenciais, configuração, DNS, banco ou Storage. Para aceitar o procedimento, registrar ensaio de recuperação de código em preview isolado, tempo medido, resultado e responsável. Metas RPO/RTO continuam propostas.
