BEGIN;
CREATE FUNCTION public.finalizar_desafio_totp(p_hash text,p_admin uuid,p_step bigint) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
  -- O backend deve verificar criptograficamente o TOTP antes desta chamada.
  PERFORM 1 FROM public.admin_mfa WHERE admin_id=p_admin AND enabled_at IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM public.admin_mfa_challenges WHERE token_hash=p_hash AND admin_id=p_admin AND consumed_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT public.consumir_passo_mfa(p_admin,p_step) THEN RETURN false; END IF;
  IF NOT public.consumir_desafio_mfa(p_hash,p_admin) THEN RAISE EXCEPTION 'Desafio indisponível'; END IF;
  RETURN true;
END;
$f$;
REVOKE ALL ON FUNCTION public.finalizar_desafio_totp(text,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalizar_desafio_totp(text,uuid,bigint) TO service_role;
COMMIT;