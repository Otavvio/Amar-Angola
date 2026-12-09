-- Reconciliação somente leitura; não exclui nem modifica fotografias.
SELECT
 (SELECT count(*) FROM storage.objects o WHERE o.bucket_id='galeria' AND NOT EXISTS(SELECT 1 FROM public.gallery_items g WHERE g.storage_path=o.name)) AS arquivos_orfaos,
 (SELECT count(*) FROM public.gallery_items g WHERE NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='galeria' AND o.name=g.storage_path)) AS registros_sem_arquivo,
 (SELECT count(*) FROM public.gallery_items WHERE estado='aprovada' AND (nullif(trim(autorizacao_ref),'') IS NULL OR autorizacao_verificada_em IS NULL OR autorizacao_verificada_por IS NULL)) AS aprovacoes_incompletas,
 (SELECT public FROM storage.buckets WHERE id='galeria') AS bucket_publico;
