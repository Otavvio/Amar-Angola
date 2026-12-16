# Homologação PostgreSQL isolado — 16/12/2026

## Ambiente e recorte
Referência: 81d0cb71a6fd3a92b2613be483469c77b106f46f. PostgreSQL 17.12 local descartável, binários de teste @embedded-postgres/linux-x64@17.12.0-beta.19 obtidos no registro npm, sem dependências adicionadas ao projeto. Nenhum dado ou segredo real. O ambiente bloqueou sockets Unix (EPERM); foi utilizado o processo único `postgres --single -j`, sem serviço de rede. Não houve teste de concorrência entre conexões. O Storage e papéis Supabase foram representados por tabelas e roles sintéticas; não equivalem ao serviço remoto. MFA foi simulado apenas na base descartável (chamadas SQL após uma suposta verificação criptográfica), não ativado no aplicativo.

## Preparação reproduzível
Criar um cluster PostgreSQL 17 descartável sem rede, um banco vazio com nome amar_angola_teste_<sufixo>, roles NOLOGIN anon/authenticated e service_role com BYPASSRLS (somente no cluster de teste). Para verificar auditoria de Storage, criar schema storage, tabelas buckets(id text PK, public boolean, file_size_limit bigint, allowed_mime_types text[]) e objects(bucket_id text, name text), habilitar RLS em objects e inserir bucket galeria privado, 5242880 bytes, JPEG/PNG/WebP. Aplicar na ordem:
1. schema, financeiro, cancelar-movimentacao, encerrar-apadrinhamento, encerramento-contribuicoes-canceladas, auditoria-financeira.
2. galeria-autorizacoes, auditoria-galeria, auditoria-galeria-envio-exclusao, indices-auditoria.
3. relatorios-semestrais, relatorios-idempotencia, relatorios-apadrinhamentos-mensais, sessao-inatividade.
4. mfa-estrutura, mfa-desafios, mfa-consumo-passo, mfa-consumo-recuperacao, mfa-finalizar-totp, mfa-criar-sessao-totp, mfa-limpeza-desafios.

São 21 arquivos SQL de DDL, todos executados sem erro local. Os arquivos propostos de MFA não são autorização de aplicação remota. Executar scripts/testes-postgres-isolado.sql como superusuário somente no banco descartável vazio; verificar 14 mensagens PASS, nenhuma mensagem ERROR/FATAL e zero administradores após ROLLBACK. Caso use psql local, utilizar ON_ERROR_STOP=1. Nunca apontar para produção. O teste injeta falhas temporárias em triggers, revertidas na transação.

## Evidências
- 14 grupos aprovados em PostgreSQL real: criação e auditoria, duplicidade, encerramento e período, rollback de cancelamento por falha de auditoria, cancelamento repetido, relatório/histórico/idempotência, conflito/versionamento, semestre aberto, sessão/inatividade/revogação, rollback MFA, emissão única/replay, recuperação de uso único, autorização/exclusão de galeria, RLS e permissões.
- Auditoria de catálogo scripts/auditar-supabase.sql: 43 OK, 0 FALHA, 0 AUSENTE, 36 REVISAR. As 36 rotinas acessíveis nesta instalação local pertencem exclusivamente à extensão pgcrypto (consulta pg_depend/pg_extension) e nenhuma é SECURITY DEFINER. Revisar exposição na instalação real; não equivale a 36 vulnerabilidades.
- 125 testes Node do build anterior e npm audit sem vulnerabilidades conhecidas; este roteiro SQL é um conjunto separado, não incluído na contagem Node.
- Nenhum registro administrador após ROLLBACK.

## Bloqueios de entrega
Conector Supabase apresentou 28P01 nas rodadas anteriores. O roteiro comprova comportamento do schema reconstruído, não o estado remoto nem restauração de backup real. Testes simultâneos, integridade do banco ativo, Storage real, backup/restore, revisão jurídica e homologação manual permanecem pendentes. Não publicar, não contratar plano, não ativar MFA, doações, galeria ou contador.

## Segunda rodada — concorrência real em TCP loopback
Referência 774b5d70909bd7b5f253d2f8768b7d5d6f75e619. PostgreSQL 17.12 descartável com rede restrita a 127.0.0.1 e sockets Unix desabilitados, cliente pg@8.16.3 em diretório de teste separado. O delimitador inicial incorreto `DO $ BEGIN` foi corrigido para `DO $$ BEGIN`; 21 DDL e 14 grupos de regressão foram reexecutados com sucesso, zero administradores após rollback. Não se presume que a revisão anterior do roteiro pudesse ser executada sem essa correção.

O script `scripts/testes-concorrencia-isolada.mjs` abre duas conexões operacionais e uma observadora, confirma PIDs distintos, mantém a primeira transação aberta e exige `pg_blocking_pids` indicar bloqueio da segunda antes de liberar o commit. Usa somente dados fictícios e não acessa Supabase. Oito cenários aprovados:

| Cenário | Resultado |
|---|---|
| Cancelamento duplicado | Um sucesso, uma rejeição e uma auditoria |
| Encerramento antes da contribuição futura | Contribuição rejeitada (23514) |
| Contribuição futura antes do encerramento | Encerramento rejeitado |
| Relatório com mesmo UUID | Mesmo UUID, sem duplicação |
| Relatórios simultâneos com UUIDs distintos | Versões consecutivas 1, 2, 3 no conjunto |
| MFA mesmo desafio | Uma sessão |
| MFA desafios distintos com mesmo passo | Uma sessão |
| Código de recuperação MFA | Consumo único |

### Reproduzir com PostgreSQL local
Em uma cópia descartável do repositório, instalar somente nesse diretório o cliente de teste `npm install --no-save --package-lock=false --ignore-scripts pg@8.16.3`. Não adicionar ao aplicativo nem ao deploy. Preparar um cluster novo PostgreSQL 17, isolado de serviços externos, com superusuário exclusivamente fictício aa_teste; escutar apenas 127.0.0.1:55432, desabilitar sockets Unix quando necessário e definir cluster_name=amar_angola_isolado. Nunca reutilizar cluster com dados reais, túnel ou porta encaminhada. A autenticação trust usada nesta instância efêmera só é aceitável em ambiente isolado e descartável, não em estação compartilhada nem produção. O script rejeita cluster sem marcador, usuário/endereço divergentes e banco já existente; cria banco e roles de teste, aplica DDL e executa os testes. Executar `node scripts/testes-concorrencia-isolada.mjs`. Encerrar e eliminar o cluster descartável após o teste; não conectar o app real.

A execução comprovou o recorte SQL, não ativação concorrente de MFA com login convencional, expiração durante espera, fluxo criptográfico, concorrência via HTTP nem comportamento remoto. Não constitui cópia real ou restauração de backup. Acesso Supabase, Storage real, backup/restore e homologação manual ainda pendentes.

## Terceira rodada — revogação e expiração concorrentes
Referência 2db2c56399fa087b055e986de77fc71262e7d618. Os 21 DDL e 14 grupos SQL de regressão foram reaplicados em PostgreSQL 17.12 descartável. O roteiro agora confirmou dez cenários de concorrência, com dez bloqueios reais observados via pg_blocking_pids. Os dois adicionais: revogação de sessão antes de liberar a validação concorrente (resultado false); desafio MFA expirado enquanto a segunda conexão aguardava bloqueio (nenhuma sessão criada, nenhum passo ou desafio consumido). A ativação concorrente com login convencional e o fluxo MFA criptográfico completo permanecem pendentes. Nenhuma migração remota, alteração de credencial ou habilitação de MFA.

## Quarta rodada — serialização proposta (não aplicada remotamente)
Referência 58a7e71c0453c6cdaea7d945c2407f7fa637ae76. O roteiro de concorrência passou a executar 22 DDL incluindo `sql/mfa-serializacao-sessoes-proposta.sql` somente no cluster descartável. PostgreSQL 17.12 confirmou novamente 14 grupos de regressão, agora 13 cenários concorrentes com `pg_blocking_pids` e três grupos adicionais de verificação da proposta. Ativação antes do login convencional e criação de fator ativo antes do login convencional rejeitaram a emissão (23514); login anterior à ativação foi revogado. Mudança do segredo revogou sessão e removeu desafios; associação a desafio inválido foi rejeitada; isolamento diferente de READ COMMITTED foi rejeitado. A proposta não prova segurança diante de service_role comprometido, não implementa verificação TOTP e deve ser homologada integralmente antes de migração remota. MFA permanece desativado. Consulte CONCORRENCIA-AUTENTICACAO.md para lacunas e critérios.
