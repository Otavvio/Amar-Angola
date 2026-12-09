BEGIN;
CREATE TABLE public.admin_mfa_challenges (
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[0-9a-f]{64}$'),
 admin_id uuid NOT NULL REFERENCES public.admin_mfa(admin_id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '5 minutes'),
 consumed_at timestamptz,
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '5 minutes')
);
CREATE INDEX admin_mfa_challenges_expiry_idx ON public.admin_mfa_challenges(expires_at);
ALTER TABLE public.admin_mfa_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_mfa_challenges FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.admin_mfa_challenges TO service_role;
CREATE FUNCTION public.consumir_desafio_mfa(p_hash text,p_admin uuid) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
UPDATE public.admin_mfa_challenges SET consumed_at=clock_timestamp() WHERE token_hash=p_hash AND admin_id=p_admin AND consumed_at IS NULL AND expires_at>clock_timestamp() AND EXISTS(SELECT 1 FROM public.admin_mfa m WHERE m.admin_id=p_admin AND m.enabled_at IS NOT NULL);
RETURN FOUND;
END;
$f$;
REVOKE ALL ON FUNCTION public.consumir_desafio_mfa(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consumir_desafio_mfa(text,uuid) TO service_role;
COMMIT;