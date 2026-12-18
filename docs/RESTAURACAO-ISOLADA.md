# Recuperação isolada

Usar exclusivamente instância PostgreSQL descartável local, sem conexão com produção, sem dados externos e com acesso restrito. Instalar versão compatível com origem e preparar dependências Supabase, roles e extensões necessárias. Nunca apontar pg_restore para o projeto ativo.

1. Validar arquivo com scripts/validar-backup.ps1. Checksum não autentica origem; manter manifesto em armazenamento protegido.
2. Criar banco vazio na instância isolada, confirmar host, porta, identidade e nome antes de restaurar. Revisar catálogo e SQL do dump em ambiente restrito; dumps podem conter código executável.
3. Restaurar com pg_restore --exit-on-error --single-transaction, sem --clean, usando conexão local explicitamente selecionada. Preservar permissões e dependências ou registrar divergências; não ignorar erros de roles.
4. Validar onze tabelas, totais financeiros, referências, funções e RLS. Revogar sessões e desafios restaurados antes de qualquer teste de aplicação. Não conectar serviços reais nem enviar notificações.
5. Restaurar objetos privados separadamente, conferir hashes e referências. Registrar duração e resultados. Destruir ambiente de teste conforme política de retenção.

Não existe restauração comprovada até executar este procedimento. Não promover dados restaurados para produção sem autorização específica.

Antes de revogar sessões no destino, gerar e comparar os manifestos de integridade das 11 tabelas base conforme BACKUP-RECUPERACAO.md. Rejeitar divergências e cobertura incompleta; depois da comparação, revogar sessões e desafios. Igualdade dos hashes agregados não comprova catálogo, autenticidade ou restauração de objetos. Não capturar valores reais em Git/chat.

Ensaio nativo de 18/12/2026 aprovado com pg_dump/pg_restore 17.12 e dados sintéticos. Preparar cluster exclusivo com cluster_name=amar_angola_isolado, endereço 127.0.0.1 e banco descartável com prefixo amar_angola_teste_. Conferir identidade e ausência de objetos; `scripts/preparar-restauracao-isolada.sql` remove apenas schema public vazio via DROP RESTRICT, pois o dump custom recria o schema. Nunca executar em banco real. O filtro --schema=public sozinho omitiu pgcrypto no ensaio: incluir --extension=pgcrypto, revisar TOC e instalar dependências compatíveis, inclusive schema da extensão se distinto. A restauração do recorte public não substitui a recuperação de Storage, Auth ou extensões fora dele. PowerShell ajustado mas não executado; validação real pendente.
