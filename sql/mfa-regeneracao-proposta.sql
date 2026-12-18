-- PROPOSTA para banco descartável; não aplicar ao Supabase real.
-- Depende da serialização MFA e das tabelas/funções anteriores.
BEGIN;
CREATE FUNCTION public.regenerar_codigos_mfa(p_admin uuid,p_sid uuid,p_cifrado text,p_step bigint,p_hashes text[])
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN
  RAISE EXCEPTION 'Regeneração MFA requer READ COMMITTED' USING ERRCODE='25001';
 END IF;
 IF p_step IS NULL OR p_step<0 OR p_hashes IS NULL OR cardinality(p_hashes)<>10 OR
  EXISTS(SELECT 1 FROM unnest(p_hashes) x WHERE x IS NULL OR x !~ '^[0-9a-f]{64}$') OR
  (SELECT count(DISTINCT x) FROM unnest(p_hashes) x)<>10 THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(31003,1);
 -- Backend deve reautenticar por senha e validar TOTP da cifra exata.
 PERFORM 1 FROM public.admin_mfa WHERE admin_id=p_admin AND enabled_at IS NOT NULL
  AND secret_encrypted=p_cifrado FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.admin_sessions WHERE id=p_sid AND admin_id=p_admin AND revoked_at IS NULL
  AND expires_at>clock_timestamp() AND last_activity_at>clock_timestamp()-interval '30 minutes' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM public.admin_mfa_recovery WHERE admin_id=p_admin AND code_hash=ANY(p_hashes)) THEN RETURN false; END IF;
 IF public.consumir_passo_mfa(p_admin,p_step) IS DISTINCT FROM true THEN RETURN false; END IF;
 DELETE FROM public.admin_mfa_recovery WHERE admin_id=p_admin;
 INSERT INTO public.admin_mfa_recovery(admin_id,code_hash) SELECT p_admin,x FROM unnest(p_hashes) x;
 UPDATE public.admin_sessions SET revoked_at=clock_timestamp() WHERE admin_id=p_admin AND revoked_at IS NULL;
 DELETE FROM public.admin_mfa_challenges WHERE admin_id=p_admin;
 INSERT INTO public.audit_logs(admin_id,acao,recurso,recurso_id,detalhes)
 VALUES(p_admin,'regenerar_recuperacao_mfa','administrador',p_admin::text,'{}'::jsonb);
 RETURN true;
END;
$f$;
REVOKE ALL ON FUNCTION public.regenerar_codigos_mfa(uuid,uuid,text,bigint,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.regenerar_codigos_mfa(uuid,uuid,text,bigint,text[]) TO service_role;
COMMIT;
