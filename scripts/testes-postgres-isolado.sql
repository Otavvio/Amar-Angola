-- Somente instância descartável local, depois de aplicar o SQL versionado.
-- Não executar no Supabase ativo. Todos os dados fictícios são revertidos.
BEGIN;
SET LOCAL log_min_messages=notice;
DO $$ BEGIN
 IF current_database() !~ '^amar_angola_teste_[a-z0-9_]+$' THEN
  RAISE EXCEPTION 'Banco de teste isolado obrigatório';
 END IF;
 IF EXISTS(SELECT 1 FROM public.admins) THEN RAISE EXCEPTION 'Banco de teste deve estar vazio'; END IF;
END $$;
-- Injeção de falha exclusivamente no ambiente isolado, revertida ao final.
CREATE FUNCTION pg_temp.falhar_auditoria_teste() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF NEW.detalhes->>'motivo'='FALHA-TESTE' THEN RAISE EXCEPTION 'Falha sintética'; END IF; RETURN NEW; END $$;
CREATE TRIGGER falha_auditoria_teste BEFORE INSERT ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION pg_temp.falhar_auditoria_teste();
CREATE FUNCTION pg_temp.falhar_sessao_teste() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF current_setting('amar.teste_falhar_sessao',true)='sim' THEN RAISE EXCEPTION 'Falha sintética de sessão'; END IF; RETURN NEW; END $$;
CREATE TRIGGER falha_sessao_teste BEFORE INSERT ON public.admin_sessions FOR EACH ROW EXECUTE FUNCTION pg_temp.falhar_sessao_teste();
SET LOCAL ROLE service_role;
DO $teste$
DECLARE a uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid(); s uuid; f uuid; j jsonb; passo bigint; h text:=repeat('a',64); h2 text:=repeat('b',64); rec text:=repeat('c',64);
BEGIN
 INSERT INTO public.admins(id,username,password_hash) VALUES(a,'SINTETICO-TESTE','não é hash real');
 INSERT INTO public.apadrinhamentos(id,referencia,inicio,created_by) VALUES(v,'SINTETICO','2025-01-01',a);
 INSERT INTO public.movimentacoes(id,tipo,valor,data,descricao,created_by,apadrinhamento_id) VALUES
 (m,'apadrinhamento',20.01,'2025-02-02','SINTETICO',a,v),(d,'doacao',100.29,'2025-01-02','SINTETICO',a,NULL),(e,'despesa',30.10,'2025-03-01','SINTETICO',a,NULL);
 IF (SELECT count(*) FROM public.audit_logs WHERE acao='criar')<>4 THEN RAISE EXCEPTION 'auditoria-criacao'; END IF;
 RAISE NOTICE 'PASS: criação e auditoria financeira';
 BEGIN
  INSERT INTO public.movimentacoes(id,tipo,valor,data,descricao,created_by) VALUES(d,'doacao',1,'2025-01-02','DUPLICADO',a);
  RAISE EXCEPTION 'duplicidade aceita';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 RAISE NOTICE 'PASS: identificador duplicado rejeitado';
 IF public.encerrar_apadrinhamento(v,'2025-01-31','SINTETICO',a) IS DISTINCT FROM false THEN RAISE EXCEPTION 'encerramento indevido'; END IF;
 IF public.encerrar_apadrinhamento(v,'2025-02-02','SINTETICO',a) IS DISTINCT FROM true THEN RAISE EXCEPTION 'encerramento válido'; END IF;
 BEGIN
  INSERT INTO public.movimentacoes(tipo,valor,data,descricao,created_by,apadrinhamento_id) VALUES('apadrinhamento',1,'2025-02-03','FORA',a,v);
  RAISE EXCEPTION 'contribuição fora do período aceita';
 EXCEPTION WHEN check_violation THEN NULL; END;
 RAISE NOTICE 'PASS: encerramento e limite temporal';
 BEGIN
  PERFORM public.cancelar_movimentacao(e,'FALHA-TESTE',a);
  RAISE EXCEPTION 'ausência da falha de auditoria';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Falha sintética' THEN RAISE; END IF; END;
 IF (SELECT cancelado_em FROM public.movimentacoes WHERE id=e) IS NOT NULL THEN RAISE EXCEPTION 'cancelamento parcial'; END IF;
 RAISE NOTICE 'PASS: rollback de cancelamento quando auditoria falha';
 IF public.cancelar_movimentacao(e,'SINTETICO',a) IS DISTINCT FROM true OR public.cancelar_movimentacao(e,'SINTETICO',a) IS DISTINCT FROM false THEN RAISE EXCEPTION 'cancelamento repetido'; END IF;
 RAISE NOTICE 'PASS: cancelamento e repetição';
 IF public.consolidar_semestre(2025,1,'SINTETICO',a,r) IS DISTINCT FROM r OR public.consolidar_semestre(2025,1,'SINTETICO',a,r) IS DISTINCT FROM r THEN RAISE EXCEPTION 'idempotência relatório'; END IF;
 SELECT resumo INTO j FROM public.relatorios_semestrais WHERE id=r;
 IF j->>'saldo_periodo_centavos' IS DISTINCT FROM '12030' OR jsonb_array_length(j->'meses')<>6 OR j->>'apadrinhamentos_ativos' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'totais relatório'; END IF;
 IF j#>>'{meses,0,apadrinhamentos_ativos}' IS DISTINCT FROM '1' OR j#>>'{meses,1,apadrinhamentos_encerrados}' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'histórico mensal'; END IF;
 RAISE NOTICE 'PASS: relatório exato, idempotente e histórico mensal';
 BEGIN
  PERFORM public.consolidar_semestre(2025,1,'OUTRO',a,r);
  RAISE EXCEPTION 'conflito aceito';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 IF public.consolidar_semestre(2025,1,'NOVA VERSAO',a,r2) IS DISTINCT FROM r2 OR (SELECT versao FROM public.relatorios_semestrais WHERE id=r2)<>2 THEN RAISE EXCEPTION 'versão de relatório'; END IF;
 RAISE NOTICE 'PASS: conflito e versionamento de relatório';
 BEGIN
  PERFORM public.consolidar_semestre(9999,2,'FUTURO',a,gen_random_uuid());
  RAISE EXCEPTION 'semestre aberto aceito';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 RAISE NOTICE 'PASS: bloqueio de semestre aberto';
 INSERT INTO public.admin_sessions(admin_id,expires_at) VALUES(a,clock_timestamp()+interval '1 hour') RETURNING id INTO s;
 IF public.validar_sessao_ativa(s,a) IS DISTINCT FROM true THEN RAISE EXCEPTION 'sessão válida rejeitada'; END IF;
 UPDATE public.admin_sessions SET last_activity_at=clock_timestamp()-interval '31 minutes' WHERE id=s;
 IF public.validar_sessao_ativa(s,a) IS DISTINCT FROM false THEN RAISE EXCEPTION 'inatividade não bloqueada'; END IF;
 UPDATE public.admin_sessions SET last_activity_at=clock_timestamp(),revoked_at=clock_timestamp() WHERE id=s;
 IF public.validar_sessao_ativa(s,a) IS DISTINCT FROM false THEN RAISE EXCEPTION 'revogação não bloqueada'; END IF;
 RAISE NOTICE 'PASS: sessão válida, inatividade e revogação';
 INSERT INTO public.admin_mfa(admin_id,secret_encrypted,enabled_at) VALUES(a,repeat('x',64),clock_timestamp());
 INSERT INTO public.admin_mfa_challenges(token_hash,admin_id) VALUES(h,a),(h2,a);
 passo:=floor(extract(epoch FROM clock_timestamp())/30)::bigint;
 PERFORM set_config('amar.teste_falhar_sessao','sim',true);
 BEGIN
  PERFORM public.criar_sessao_totp(h,a,passo);
  RAISE EXCEPTION 'ausência da falha de sessão';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Falha sintética de sessão' THEN RAISE; END IF; END;
 IF (SELECT consumed_at FROM public.admin_mfa_challenges WHERE token_hash=h) IS NOT NULL OR (SELECT last_used_step FROM public.admin_mfa WHERE admin_id=a) IS NOT NULL THEN RAISE EXCEPTION 'consumo MFA parcial'; END IF;
 PERFORM set_config('amar.teste_falhar_sessao','nao',true);
 RAISE NOTICE 'PASS: rollback do desafio e passo MFA se sessão falha';
 s:=public.criar_sessao_totp(h,a,passo);
 IF s IS NULL OR public.criar_sessao_totp(h,a,passo) IS NOT NULL OR public.criar_sessao_totp(h2,a,passo) IS NOT NULL THEN RAISE EXCEPTION 'replay MFA'; END IF;
 RAISE NOTICE 'PASS: emissão única e replay MFA bloqueado (sem validar TOTP real)';
 INSERT INTO public.admin_mfa_recovery(admin_id,code_hash) VALUES(a,rec);
 IF public.consumir_codigo_mfa(a,rec) IS DISTINCT FROM true OR public.consumir_codigo_mfa(a,rec) IS DISTINCT FROM false THEN RAISE EXCEPTION 'replay recuperação'; END IF;
 RAISE NOTICE 'PASS: código de recuperação de uso único';
 f:=public.registrar_galeria_auditada(gen_random_uuid()::text||'.webp',a,true);
 BEGIN
  PERFORM public.atualizar_galeria_auditada(f,a,'Teste','','','aprovada',NULL,false);
  RAISE EXCEPTION 'aprovação indevida';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF public.atualizar_galeria_auditada(f,a,'Teste','','','aprovada','REF-SINTETICA',true) IS DISTINCT FROM true THEN RAISE EXCEPTION 'aprovação válida'; END IF;
 IF public.excluir_galeria_auditada(f,a) IS NULL OR public.excluir_galeria_auditada(f,a) IS NOT NULL THEN RAISE EXCEPTION 'exclusão'; END IF;
 RAISE NOTICE 'PASS: autorização e exclusão da galeria';
END $teste$;
RESET ROLE;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND (NOT c.relrowsecurity OR has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE'))) THEN RAISE EXCEPTION 'acesso a tabela'; END IF;
 IF has_function_privilege('anon','public.criar_sessao_totp(text,uuid,bigint)','EXECUTE') OR has_function_privilege('authenticated','public.cancelar_movimentacao(uuid,text,uuid)','EXECUTE') THEN RAISE EXCEPTION 'acesso a RPC'; END IF;
 RAISE NOTICE 'PASS: RLS e permissões das tabelas e RPCs verificadas';
END $$;
ROLLBACK;
SELECT count(*) AS administradores_restantes FROM public.admins;

