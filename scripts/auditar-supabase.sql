-- Amar Angola: auditoria de metadados, somente leitura.
-- Executar no SQL Editor do projeto correto; não é migração.
-- Nenhum dado de usuário, segredo, caminho de foto ou valor financeiro é retornado.
WITH
esperadas(nome) AS (VALUES
 ('admins'),('admin_sessions'),('stats'),('gallery_items'),('audit_logs'),
 ('apadrinhamentos'),('movimentacoes'),('relatorios_semestrais'),
 ('admin_mfa'),('admin_mfa_recovery'),('admin_mfa_challenges')
),
tabelas AS (
 SELECT e.nome,c.oid,c.relrowsecurity
 FROM esperadas e LEFT JOIN pg_namespace n ON n.nspname='public'
 LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.nome AND c.relkind IN ('r','p')
),
papeis(nome) AS (VALUES ('anon'),('authenticated')),
acessos AS (
 SELECT t.nome,t.oid,t.relrowsecurity,p.nome AS papel,
 CASE WHEN t.oid IS NOT NULL THEN
  has_table_privilege(p.nome::name,t.oid,'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
  OR has_any_column_privilege(p.nome::name,t.oid,'SELECT, INSERT, UPDATE, REFERENCES')
 END AS acesso
 FROM tabelas t CROSS JOIN papeis p
),
funcoes_esperadas(assinatura) AS (VALUES
 ('public.incrementar_visitas()'),
 ('public.validar_sessao_ativa(uuid,uuid)'),
 ('public.cancelar_movimentacao(uuid,text,uuid)'),
 ('public.encerrar_apadrinhamento(uuid,date,text,uuid)'),
 ('public.consolidar_semestre(integer,integer,text,uuid)'),
 ('public.consolidar_semestre(integer,integer,text,uuid,uuid)'),
 ('public.atualizar_galeria_auditada(uuid,uuid,text,text,text,text,text,boolean)'),
 ('public.registrar_galeria_auditada(text,uuid,boolean)'),
 ('public.excluir_galeria_auditada(uuid,uuid)')
),
rotinas AS (
 SELECT f.assinatura,p.oid,p.prosecdef,p.proconfig
 FROM funcoes_esperadas f LEFT JOIN pg_proc p ON p.oid=to_regprocedure(f.assinatura)
),
bucket AS (
 SELECT "public",file_size_limit,allowed_mime_types FROM storage.buckets WHERE id='galeria'
),
resultados AS (
 SELECT 'tabela' AS categoria,nome AS objeto,
 CASE WHEN oid IS NULL THEN 'AUSENTE' WHEN NOT relrowsecurity THEN 'FALHA' ELSE 'OK' END AS estado,
 jsonb_build_object('rls',relrowsecurity) AS detalhe FROM tabelas
 UNION ALL
 SELECT 'permissao_tabela',nome||' / '||papel,
 CASE WHEN oid IS NULL THEN 'AUSENTE' WHEN acesso THEN 'REVISAR' ELSE 'OK' END,
 jsonb_build_object('privilegio_direto_ou_herdado',acesso) FROM acessos
 UNION ALL
 SELECT 'funcao',assinatura,
 CASE WHEN oid IS NULL THEN 'AUSENTE'
 WHEN prosecdef OR has_function_privilege('anon',oid,'EXECUTE')
 OR has_function_privilege('authenticated',oid,'EXECUTE')
 OR NOT has_function_privilege('service_role',oid,'EXECUTE')
 THEN 'FALHA' ELSE 'OK' END,
 jsonb_build_object('security_definer',prosecdef,'configuracao',proconfig,
 'anon_execute',has_function_privilege('anon',oid,'EXECUTE'),
 'authenticated_execute',has_function_privilege('authenticated',oid,'EXECUTE'),
 'service_role_execute',has_function_privilege('service_role',oid,'EXECUTE')) FROM rotinas
 UNION ALL
 SELECT 'storage','galeria / privacidade e formatos',
 CASE WHEN NOT EXISTS(SELECT 1 FROM bucket) THEN 'AUSENTE'
 WHEN EXISTS(SELECT 1 FROM bucket WHERE "public" IS DISTINCT FROM false
 OR allowed_mime_types IS NULL
 OR NOT (allowed_mime_types @> ARRAY['image/jpeg','image/png','image/webp']::text[]
 AND allowed_mime_types <@ ARRAY['image/jpeg','image/png','image/webp']::text[]))
 THEN 'FALHA' ELSE 'OK' END,
 COALESCE((SELECT jsonb_build_object('publico',"public",'tipos',allowed_mime_types) FROM bucket),'{}'::jsonb)
 UNION ALL
 SELECT 'storage','galeria / capacidade nominal para backend',
 CASE WHEN NOT EXISTS(SELECT 1 FROM bucket) THEN 'AUSENTE'
 WHEN EXISTS(SELECT 1 FROM bucket WHERE file_size_limit IS NULL) THEN 'REVISAR'
 WHEN EXISTS(SELECT 1 FROM bucket WHERE file_size_limit < 2097152::bigint) THEN 'FALHA'
 ELSE 'OK' END,
 COALESCE((SELECT jsonb_build_object('limite_bytes',file_size_limit,'minimo_backend_bytes',2097152,
 'observacao','Limite nominal do bucket; nao substitui verificacao do limite global e upload autenticado') FROM bucket),'{}'::jsonb)
 UNION ALL
 SELECT 'storage','galeria / meta de configuracao 5 MiB',
 CASE WHEN NOT EXISTS(SELECT 1 FROM bucket) THEN 'AUSENTE'
 WHEN EXISTS(SELECT 1 FROM bucket WHERE file_size_limit IS DISTINCT FROM 5242880::bigint)
 THEN 'REVISAR' ELSE 'OK' END,
 COALESCE((SELECT jsonb_build_object('limite_bytes',file_size_limit,'meta_bytes',5242880) FROM bucket),'{}'::jsonb)
 UNION ALL
 SELECT 'storage_politica',policyname,'REVISAR',
 jsonb_build_object('comando',cmd,'papeis',roles,'permissividade',permissive)
 FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
 AND roles && ARRAY['public','anon','authenticated']::name[]
 UNION ALL
 SELECT 'view',c.relname,
 CASE WHEN has_table_privilege('anon',c.oid,'SELECT') OR has_table_privilege('authenticated',c.oid,'SELECT')
 OR has_any_column_privilege('anon',c.oid,'SELECT') OR has_any_column_privilege('authenticated',c.oid,'SELECT')
 THEN 'REVISAR' ELSE 'OK' END,
 jsonb_build_object('opcoes',c.reloptions)
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('v','m')
 UNION ALL
 SELECT 'funcao_exposta',p.oid::regprocedure::text,'REVISAR',
 jsonb_build_object('security_definer',p.prosecdef)
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.prokind IN ('f','p')
 AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE'))
)
SELECT categoria,objeto,estado,detalhe FROM resultados ORDER BY categoria,objeto;

-- REVISAR indica investigação necessária, não vulnerabilidade confirmada.
-- Extensões públicas podem trazer funções auxiliares com EXECUTE; avaliar finalidade.
-- Após conferir o catálogo, testar integridade por agregados separadamente.
-- Não executar correções automaticamente ou habilitar MFA a partir deste resultado.
