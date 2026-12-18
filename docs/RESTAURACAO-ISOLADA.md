# Recuperação isolada

Usar exclusivamente instância PostgreSQL descartável local, sem conexão com produção, sem dados externos e com acesso restrito. Instalar versão compatível com origem e preparar dependências Supabase, roles e extensões necessárias. Nunca apontar pg_restore para o projeto ativo.

1. Validar arquivo com scripts/validar-backup.ps1. Checksum não autentica origem; manter manifesto em armazenamento protegido.
2. Criar banco vazio na instância isolada, confirmar host, porta, identidade e nome antes de restaurar. Revisar catálogo e SQL do dump em ambiente restrito; dumps podem conter código executável.
3. Restaurar com pg_restore --exit-on-error --single-transaction, sem --clean, usando conexão local explicitamente selecionada. Preservar permissões e dependências ou registrar divergências; não ignorar erros de roles.
4. Validar onze tabelas, totais financeiros, referências, funções e RLS. Revogar sessões e desafios restaurados antes de qualquer teste de aplicação. Não conectar serviços reais nem enviar notificações.
5. Restaurar objetos privados separadamente, conferir hashes e referências. Registrar duração e resultados. Destruir ambiente de teste conforme política de retenção.

Não existe restauração comprovada até executar este procedimento. Não promover dados restaurados para produção sem autorização específica.

Antes de revogar sessões no destino, gerar e comparar os manifestos de integridade das 11 tabelas base conforme BACKUP-RECUPERACAO.md. Rejeitar divergências e cobertura incompleta; depois da comparação, revogar sessões e desafios. Igualdade dos hashes agregados não comprova catálogo, autenticidade ou restauração de objetos. Não capturar valores reais em Git/chat.
