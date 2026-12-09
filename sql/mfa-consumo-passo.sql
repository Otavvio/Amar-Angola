BEGIN;
CREATE OR REPLACE FUNCTION public.consumir_passo_mfa(p_admin uuid,p_step bigint) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
IF p_step IS NULL OR p_step<0 OR abs(p_step::numeric-floor(extract(epoch FROM clock_timestamp())/30))>1 THEN RETURN false; END IF;
UPDATE public.admin_mfa SET last_used_step=p_step WHERE admin_id=p_admin AND enabled_at IS NOT NULL AND (last_used_step IS NULL OR last_used_step<p_step);
RETURN FOUND;
END;
$f$;
REVOKE ALL ON FUNCTION public.consumir_passo_mfa(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consumir_passo_mfa(uuid,bigint) TO service_role;
COMMIT;