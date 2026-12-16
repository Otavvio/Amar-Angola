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
