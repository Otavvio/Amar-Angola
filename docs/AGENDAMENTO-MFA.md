# Agendamento de manutenção MFA

Configuração proposta: tarefa amar-angola-mfa-cleanup, diariamente às 06:00 UTC (03:00 Brasília). Confirmar cron.timezone antes de cadastrar. Consultar disponibilidade de pg_cron, habilitar conforme documentação oficial https://supabase.com/docs/guides/cron/install e revisar permissões do schema cron. Executar com identidade de manutenção autorizada, preferencialmente de privilégio mínimo, sem endpoint HTTP público.

Com a extensão habilitada e timezone UTC confirmado, registrar uma única tarefa nomeada com cron.schedule('amar-angola-mfa-cleanup','0 6 * * *','SELECT public.limpar_desafios_mfa_expirados();'). Conferir cron.job e cron.job_run_details, validar primeira execução e alertar falhas. Não habilitar tarefa antes de validar a função em ambiente isolado. Para suspender, usar cron.unschedule pelo nome da tarefa, sem remover a extensão inteira.

14/12/2026: consulta de disponibilidade falhou com 28P01 na integração PostgreSQL. Nenhuma extensão habilitada nem tarefa registrada nesta rodada. Resolver acesso sem compartilhar credenciais no chat. A função de limpeza já foi instalada anteriormente; sua execução funcional ainda não foi validada.
