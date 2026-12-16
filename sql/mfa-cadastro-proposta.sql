-- PROPOSTA exclusivamente para homologação descartável. Depende de
-- mfa-serializacao-sessoes-proposta.sql. Não aplicar ao Supabase ativo.
BEGIN;
CREATE TABLE public.admin_mfa_enrollment (
 admin_id uuid PRIMARY KEY REFERENCES public.admins(id) ON DELETE CASCADE,
 session_id uuid NOT NULL REFERENCES public.admin_sessions(id) ON DELETE CASCADE,
 token_hash text UNIQUE NOT NULL CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 secret_encrypted text NOT NULL CHECK(length(secret_encrypted) BETWEEN 32 AND 4096),
 expires_at timestamptz NOT NULL
);
ALTER TABLE public.admin_mfa_enrollment ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_mfa_enrollment FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.admin_mfa_enrollment TO service_role;

-- Só chamar após reautenticação por senha na mesma sessão (backend confiável).
-- A senha não é enviada ao SQL. O SQL não comprova a reautenticação.
CREATE FUNCTION public.iniciar_cadastro_mfa(p_admin uuid,p_sid uuid,p_hash text,p_cifrado text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'Cadastro MFA requer READ COMMITTED'; END IF;
 IF p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' OR p_cifrado IS NULL OR length(p_cifrado) NOT BETWEEN 32 AND 4096 THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(31003,1);
 IF EXISTS(SELECT 1 FROM public.admin_mfa WHERE admin_id=p_admin AND enabled_at IS NOT NULL) THEN RETURN false; END IF;
 PERFORM 1 FROM public.admin_sessions WHERE id=p_sid AND admin_id=p_admin AND revoked_at IS NULL
  AND expires_at>clock_timestamp() AND last_activity_at>clock_timestamp()-interval '30 minutes' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.admin_mfa_enrollment(admin_id,session_id,token_hash,secret_encrypted,expires_at)
 VALUES(p_admin,p_sid,p_hash,p_cifrado,clock_timestamp()+interval '5 minutes')
 ON CONFLICT(admin_id) DO UPDATE SET session_id=EXCLUDED.session_id,token_hash=EXCLUDED.token_hash,
 secret_encrypted=EXCLUDED.secret_encrypted,expires_at=EXCLUDED.expires_at;
 RETURN true;
END;
$f$;

-- Só chamar após decifrar exatamente p_cifrado e validar o TOTP no servidor.
-- Os 10 hashes de recuperação são gerados no backend, nunca pelo navegador.
CREATE FUNCTION public.confirmar_cadastro_mfa(p_admin uuid,p_sid uuid,p_hash text,p_cifrado text,p_step bigint,p_recovery text[])
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'Cadastro MFA requer READ COMMITTED'; END IF;
 IF p_step IS NULL OR p_step<0 OR p_recovery IS NULL OR cardinality(p_recovery)<>10 OR
  EXISTS(SELECT 1 FROM unnest(p_recovery) x WHERE x IS NULL OR x !~ '^[0-9a-f]{64}$') OR
  (SELECT count(DISTINCT x) FROM unnest(p_recovery) x)<>10 THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(31003,1);
 IF EXISTS(SELECT 1 FROM public.admin_mfa WHERE admin_id=p_admin AND enabled_at IS NOT NULL) THEN RETURN false; END IF;
 PERFORM 1 FROM public.admin_sessions WHERE id=p_sid AND admin_id=p_admin AND revoked_at IS NULL
  AND expires_at>clock_timestamp() AND last_activity_at>clock_timestamp()-interval '30 minutes' FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.admin_mfa_enrollment WHERE admin_id=p_admin AND session_id=p_sid AND token_hash=p_hash
  AND secret_encrypted=p_cifrado AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR abs(p_step::numeric-floor(extract(epoch FROM clock_timestamp())/30))>1 THEN RETURN false; END IF;

 INSERT INTO public.admin_mfa(admin_id,secret_encrypted,enabled_at,last_used_step)
 VALUES(p_admin,p_cifrado,clock_timestamp(),p_step)
 ON CONFLICT(admin_id) DO UPDATE SET secret_encrypted=EXCLUDED.secret_encrypted,
 enabled_at=EXCLUDED.enabled_at,last_used_step=EXCLUDED.last_used_step;
 -- Trigger de transição revoga sessões e desafios antigos.
 DELETE FROM public.admin_mfa_recovery WHERE admin_id=p_admin;
 INSERT INTO public.admin_mfa_recovery(admin_id,code_hash) SELECT p_admin,x FROM unnest(p_recovery) x;
 DELETE FROM public.admin_mfa_enrollment WHERE admin_id=p_admin;
 INSERT INTO public.audit_logs(admin_id,acao,recurso,recurso_id,detalhes)
 VALUES(p_admin,'ativar_mfa','administrador',p_admin::text,'{}'::jsonb);
 RETURN true;
END;
$f$;

REVOKE ALL ON FUNCTION public.iniciar_cadastro_mfa(uuid,uuid,text,text),public.confirmar_cadastro_mfa(uuid,uuid,text,text,bigint,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.iniciar_cadastro_mfa(uuid,uuid,text,text),public.confirmar_cadastro_mfa(uuid,uuid,text,text,bigint,text[]) TO service_role;
COMMIT;
