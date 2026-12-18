-- PROPOSTA isolada; depende da serialização MFA. Não aplicar ao banco real.
BEGIN;
CREATE FUNCTION public.criar_sessao_recuperacao_mfa(p_hash text,p_admin uuid,p_codigo_hash text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
DECLARE v_sid uuid;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN
   RAISE EXCEPTION 'Recuperação MFA requer READ COMMITTED' USING ERRCODE='25001';
 END IF;
 IF p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' OR
    p_codigo_hash IS NULL OR p_codigo_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(31003,1);
 PERFORM 1 FROM public.admin_mfa WHERE admin_id=p_admin AND enabled_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- Desafio só é emitido pelo backend após senha correta.
 PERFORM 1 FROM public.admin_mfa_challenges WHERE token_hash=p_hash AND admin_id=p_admin
  AND consumed_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF public.consumir_codigo_mfa(p_admin,p_codigo_hash) IS DISTINCT FROM true THEN RETURN NULL; END IF;
 IF public.consumir_desafio_mfa(p_hash,p_admin) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Desafio indisponível'; END IF;
 -- Recovery não desativa o fator e não redefine a senha. Revoga todas as
 -- sessões anteriores e invalida os demais desafios dessa conta.
 UPDATE public.admin_sessions SET revoked_at=clock_timestamp() WHERE admin_id=p_admin AND revoked_at IS NULL;
 DELETE FROM public.admin_mfa_challenges WHERE admin_id=p_admin AND token_hash<>p_hash;
 INSERT INTO public.admin_sessions(admin_id,expires_at,mfa_challenge_hash)
 VALUES(p_admin,clock_timestamp()+interval '8 hours',p_hash) RETURNING id INTO v_sid;
 INSERT INTO public.audit_logs(admin_id,acao,recurso,recurso_id,detalhes)
 VALUES(p_admin,'recuperar_mfa','sessao',v_sid::text,'{}'::jsonb);
 RETURN v_sid;
END;
$f$;
REVOKE ALL ON FUNCTION public.criar_sessao_recuperacao_mfa(text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.criar_sessao_recuperacao_mfa(text,uuid,text) TO service_role;
COMMIT;
