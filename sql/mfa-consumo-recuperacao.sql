BEGIN;
CREATE OR REPLACE FUNCTION public.consumir_codigo_mfa(p_admin uuid,p_hash text) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
IF p_hash IS NULL OR p_hash !~ '^[0-9a-f]{64}$' THEN RETURN false; END IF;
UPDATE public.admin_mfa_recovery r SET used_at=clock_timestamp() WHERE r.admin_id=p_admin AND r.code_hash=p_hash AND r.used_at IS NULL AND EXISTS(SELECT 1 FROM public.admin_mfa m WHERE m.admin_id=r.admin_id AND m.enabled_at IS NOT NULL);
RETURN FOUND;
END;
$f$;
REVOKE ALL ON FUNCTION public.consumir_codigo_mfa(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consumir_codigo_mfa(uuid,text) TO service_role;
COMMIT;