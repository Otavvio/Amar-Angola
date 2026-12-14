-- Migração proposta; aplicar somente após revisão e teste isolado.
BEGIN;
CREATE FUNCTION public.criar_sessao_totp(p_hash text,p_admin uuid,p_step bigint)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
DECLARE v_sid uuid;
BEGIN
  -- Exclusivo do backend após validação criptográfica do código.
  IF public.finalizar_desafio_totp(p_hash,p_admin,p_step) IS DISTINCT FROM true THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.admin_sessions(admin_id,expires_at)
  VALUES(p_admin,clock_timestamp()+interval '8 hours')
  RETURNING id INTO v_sid;
  RETURN v_sid;
END;
$f$;
REVOKE ALL ON FUNCTION public.criar_sessao_totp(text,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.criar_sessao_totp(text,uuid,bigint) TO service_role;
COMMIT;
