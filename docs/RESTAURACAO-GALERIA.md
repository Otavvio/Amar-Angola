# Recuperação da galeria privada

1. Validar a cópia com node scripts/validar-backup-galeria.mjs DIRETORIO. Conferir manifesto protegido e inventário da origem capturado durante suspensão de mutações.
2. Preparar ambiente Supabase isolado, bucket galeria privado, sem publicação ou integração com produção. Confirmar destino e permissões antes de qualquer upload. Não contratar recursos sem autorização.
3. Restaurar cada objeto pelo cliente Storage autenticado, usando o caminho original do manifesto, sem sobrescrita (upsert false). Validar caminhos, tamanho e MIME conforme configuração do bucket. Não inserir diretamente em storage.objects. Manter arquivos e manifesto em volume criptografado.
4. Baixar novamente cada objeto do destino e comparar SHA-256 e tamanho. Conciliar caminhos com gallery_items restaurada; registrar órfãos e ausências sem exclusão automática.
5. Manter galeria pública desabilitada; revisar autorizações vigentes antes de eventual publicação. Validar acesso privado e rejeição de acesso anônimo com imagens sintéticas.
6. Registrar resultado, duração e divergências. Não promover ambiente nem sobrescrever produção sem aprovação específica.

A recuperação real permanece pendente. O manifesto não comprova autenticidade nem completude sozinho. Não usar fotografias reais para testes desnecessários.
