-- Captura SOMENTE LEITURA. Executar no banco correto, com mutações suspensas
-- durante dump e manifesto; no destino, antes de revogar sessões restauradas.
-- Saída privada: hashes agregados e contagens, nunca registros em claro.
-- Comparar somente no mesmo schema e versão PostgreSQL compatível.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle = 'ISO, YMD';
SET LOCAL IntervalStyle = 'iso_8601';
WITH esperadas(nome) AS (VALUES
 ('admins'),('admin_sessions'),('stats'),('gallery_items'),('audit_logs'),
 ('apadrinhamentos'),('movimentacoes'),('relatorios_semestrais'),
 ('admin_mfa'),('admin_mfa_recovery'),('admin_mfa_challenges')
), linhas(nome,dados) AS (
 SELECT 'admins',to_jsonb(t) FROM public.admins t UNION ALL
 SELECT 'admin_sessions',to_jsonb(t) FROM public.admin_sessions t UNION ALL
 SELECT 'stats',to_jsonb(t) FROM public.stats t UNION ALL
 SELECT 'gallery_items',to_jsonb(t) FROM public.gallery_items t UNION ALL
 SELECT 'audit_logs',to_jsonb(t) FROM public.audit_logs t UNION ALL
 SELECT 'apadrinhamentos',to_jsonb(t) FROM public.apadrinhamentos t UNION ALL
 SELECT 'movimentacoes',to_jsonb(t) FROM public.movimentacoes t UNION ALL
 SELECT 'relatorios_semestrais',to_jsonb(t) FROM public.relatorios_semestrais t UNION ALL
 SELECT 'admin_mfa',to_jsonb(t) FROM public.admin_mfa t UNION ALL
 SELECT 'admin_mfa_recovery',to_jsonb(t) FROM public.admin_mfa_recovery t UNION ALL
 SELECT 'admin_mfa_challenges',to_jsonb(t) FROM public.admin_mfa_challenges t
), digests AS (
 SELECT nome,encode(sha256(convert_to(dados::text,'UTF8')),'hex') AS hash FROM linhas
), agrupado AS (
 SELECT e.nome,count(d.hash)::text AS quantidade,
 encode(sha256(convert_to(coalesce(string_agg(d.hash,'' ORDER BY d.hash COLLATE "C"),''),'UTF8')),'hex') AS sha256
 FROM esperadas e LEFT JOIN digests d ON d.nome=e.nome GROUP BY e.nome
), extras AS (
 SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT EXISTS(SELECT 1 FROM esperadas e WHERE e.nome=c.relname)
)
SELECT jsonb_build_object('versao',1,'tabelas',(SELECT jsonb_object_agg(nome,jsonb_build_object('quantidade',quantidade,'sha256',sha256)) FROM agrupado),
 'tabelas_nao_cobertas',coalesce((SELECT jsonb_agg(relname ORDER BY relname) FROM extras),'[]'::jsonb)) AS manifesto;
COMMIT;
