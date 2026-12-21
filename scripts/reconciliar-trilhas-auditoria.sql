-- Conciliação de homologação: somente leitura, sem dados pessoais ou valores.
-- Zero divergências indica correspondência nas regras testadas; não substitui
-- auditoria de autorização, conferência financeira ou backup real.
-- Não corrija divergências automaticamente nem exclua registros históricos.
WITH verificacoes AS (
 SELECT 'movimentacao_sem_criacao' AS verificacao, count(*) AS divergencias FROM public.movimentacoes m WHERE NOT EXISTS (SELECT 1 FROM public.audit_logs a WHERE a.recurso='movimentacao' AND a.acao='criar' AND a.recurso_id=m.id::text AND a.admin_id=m.created_by)
 UNION ALL SELECT 'cancelamento_sem_auditoria',count(*) FROM public.movimentacoes m WHERE m.cancelado_em IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.audit_logs a WHERE a.recurso='movimentacao' AND a.acao='cancelar' AND a.recurso_id=m.id::text AND a.admin_id=m.cancelado_por)
 UNION ALL SELECT 'cancelamento_incompleto',count(*) FROM public.movimentacoes WHERE cancelado_em IS NOT NULL AND (cancelado_por IS NULL OR nullif(btrim(cancelamento_motivo),'') IS NULL)
 UNION ALL SELECT 'apadrinhamento_sem_criacao',count(*) FROM public.apadrinhamentos p WHERE NOT EXISTS (SELECT 1 FROM public.audit_logs a WHERE a.recurso='apadrinhamento' AND a.acao='criar' AND a.recurso_id=p.id::text AND a.admin_id=p.created_by)
 UNION ALL SELECT 'encerramento_sem_auditoria',count(*) FROM public.apadrinhamentos p WHERE p.encerramento IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.audit_logs a WHERE a.recurso='apadrinhamento' AND a.acao='encerrar' AND a.recurso_id=p.id::text)
 UNION ALL SELECT 'relatorio_sem_auditoria',count(*) FROM public.relatorios_semestrais r WHERE NOT EXISTS (SELECT 1 FROM public.audit_logs a WHERE a.recurso='relatorio' AND a.acao='consolidar' AND a.recurso_id=r.id::text AND a.admin_id=r.created_by)
 UNION ALL SELECT 'contribuicao_vigente_fora_periodo',count(*) FROM public.movimentacoes m JOIN public.apadrinhamentos p ON p.id=m.apadrinhamento_id WHERE m.tipo='apadrinhamento' AND m.cancelado_em IS NULL AND (m.data<p.inicio OR (p.encerramento IS NOT NULL AND m.data>p.encerramento))
 UNION ALL SELECT 'galeria_sem_auditoria_envio',count(*) FROM public.gallery_items g WHERE NOT EXISTS (SELECT 1 FROM public.audit_logs a WHERE a.recurso='galeria' AND a.acao='enviar_privado' AND a.recurso_id=g.id::text)
)
SELECT verificacao,divergencias FROM verificacoes ORDER BY verificacao;
