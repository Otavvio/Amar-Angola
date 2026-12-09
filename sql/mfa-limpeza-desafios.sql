BEGIN;
CREATE OR REPLACE FUNCTION public.limpar_desafios_mfa_expirados() RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
DECLARE removidos integer;
BEGIN
  WITH lote AS (SELECT token_hash FROM public.admin_mfa_challenges WHERE expires_at < clock_timestamp()-interval '24 hours' ORDER BY expires_at LIMIT 1000 FOR UPDATE SKIP LOCKED)
  DELETE FROM public.admin_mfa_challenges c USING lote WHERE c.token_hash=lote.token_hash;
  GET DIAGNOSTICS removidos = ROW_COUNT;
  RETURN removidos;
END;
$f$;
REVOKE ALL ON FUNCTION public.limpar_desafios_mfa_expirados() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.limpar_desafios_mfa_expirados() TO service_role;
COMMIT;
