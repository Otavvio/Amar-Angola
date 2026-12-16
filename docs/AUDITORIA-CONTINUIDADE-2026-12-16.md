# Auditoria de continuidade — 16/12/2026

## Referência técnica
- Branch: seguranca-lancamento.
- Commit de aplicação: 652c83edc9e2ad7f5f7ba14b3db5d03dd870d03e.
- Preview protegido READY: https://amar-angola-htr66sb47-dev-birth.vercel.app/.
- 91 testes automatizados aprovados e npm audit sem vulnerabilidades conhecidas na implantação anterior a este registro.
- 12 funções Serverless; nenhum upgrade de plano. MFA, doações públicas e galeria pública permanecem bloqueados.
- Testes HTTP anteriores comprovam bloqueio sem sessão, mas não comprovam conexão autenticada com PostgreSQL.

## Supabase — bloqueio de administração
O projeto wkvdbtwswnvcakvuvvwg retorna ACTIVE_HEALTHY (PostgreSQL 17), mas execute_sql e list_migrations retornam FATAL 28P01 para postgres; list_tables retorna 28P01 para supabase_read_only_user. O verificador de issues informa cobertura de segurança, desempenho e saúde indisponível porque o projeto está hibernado. Consulta agregada dos logs retornou vazia; isso não comprova ausência de falhas. A tentativa de abrir o painel oficial encontrou tela de login, sem sessão autenticada. Nenhuma senha, política, configuração ou dado foi alterado.

## Revisão estática
Os SQL versionados preveem onze tabelas administrativas, RLS, revogação de acesso de anon/authenticated e funções de negócio com SECURITY INVOKER. Isso não comprova que o banco remoto corresponde ao repositório. Os scripts de MFA propostos não foram aplicados nesta etapa. O schema inicial possui comentário histórico de limite 2 MiB, enquanto a especificação de homologação mais recente é 5 MiB; verificar o bucket efetivo sem modificá-lo.

## Próxima execução
1. Restabelecer acesso ao painel ou ao conector sem divulgar credenciais. Não redefinir senha do banco sem avaliar consumidores da conexão.
2. Executar scripts/auditar-supabase.sql no SQL Editor do projeto correto. O script consulta catálogo, não altera dados e não retorna registros pessoais.
3. Conferir os resultados e os advisors; itens REVISAR exigem inspeção e não indicam automaticamente vulnerabilidade. Verificar políticas efetivas, inclusive as de Storage, e integridade referencial/financeira por agregados.
4. Verificar sessões ativas, estado do MFA (sem exibir segredos), inventário de banco e objetos e disponibilidade de backup independente.
5. Testar restauração apenas isoladamente após obter cópia autorizada; não restaurar sobre o banco ativo.

## Limites da evidência
A consulta de auditoria foi preparada, não executada contra o servidor por causa do erro de autenticação. Não há certificação de integridade, RLS efetivo, backup ou restauração nesta data. A conta do painel e as verificações manuais permanecem pendentes; não liberar produção.
