BEGIN;
ALTER TABLE public.admin_sessions ADD COLUMN IF NOT EXISTS last_activity_at timestamptz NOT NULL DEFAULT now();
CREATE OR REPLACE FUNCTION public.validar_sessao_ativa(p_sid uuid,p_admin uuid) RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $f$
BEGIN
UPDATE public.admin_sessions SET last_activity_at=greatest(last_activity_at,clock_timestamp()) WHERE id=p_sid AND admin_id=p_admin AND revoked_at IS NULL AND expires_at>clock_timestamp() AND last_activity_at>clock_timestamp()-interval '30 minutes';
RETURN FOUND;
END;
$f$;
REVOKE ALL ON FUNCTION public.validar_sessao_ativa(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.validar_sessao_ativa(uuid,uuid) TO service_role;
COMMIT;