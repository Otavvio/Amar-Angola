-- PROPOSTA: aplicar apenas em banco descartavel para homologacao.
-- Nao aplicar ao Supabase ativo, nem habilitar MFA sem aprovacao.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.admin_mfa IN SHARE ROW EXCLUSIVE MODE;
DO $guard$ BEGIN
 IF EXISTS(SELECT 1 FROM public.admin_mfa WHERE enabled_at IS NOT NULL) THEN
   RAISE EXCEPTION 'Proposta exige MFA desativado e mutacoes suspensas';
 END IF;
END $guard$;
ALTER TABLE public.admin_sessions ADD COLUMN mfa_challenge_hash text
 CHECK (mfa_challenge_hash IS NULL OR mfa_challenge_hash ~ '^[0-9a-f]{64}$');
CREATE UNIQUE INDEX admin_sessions_mfa_challenge_unique
 ON public.admin_sessions(mfa_challenge_hash) WHERE mfa_challenge_hash IS NOT NULL;

-- Bloqueio global curto: este sistema administrativo tem poucos usuarios.
-- Adquirir antes de bloquear linhas MFA evita a janela entre consulta e INSERT.
CREATE FUNCTION public.travar_transicao_mfa() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN
   RAISE EXCEPTION 'Transicao MFA requer READ COMMITTED' USING ERRCODE='25001';
 END IF;
 PERFORM pg_advisory_xact_lock(31003,1);
 RETURN NULL;
END;
$f$;
CREATE TRIGGER serializar_mfa BEFORE INSERT OR UPDATE OR DELETE ON public.admin_mfa
 FOR EACH STATEMENT EXECUTE FUNCTION public.travar_transicao_mfa();
CREATE TRIGGER serializar_emissao_sessao BEFORE INSERT ON public.admin_sessions
 FOR EACH STATEMENT EXECUTE FUNCTION public.travar_transicao_mfa();

CREATE FUNCTION public.exigir_fator_sessao() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
DECLARE v_enabled timestamptz;
BEGIN
 SELECT enabled_at INTO v_enabled FROM public.admin_mfa WHERE admin_id=NEW.admin_id;
 IF v_enabled IS NULL THEN
   IF NEW.mfa_challenge_hash IS NOT NULL THEN
     RAISE EXCEPTION 'Desafio sem fator ativo' USING ERRCODE='23514';
   END IF;
 ELSE
   IF NEW.mfa_challenge_hash IS NULL OR NOT EXISTS(
     SELECT 1 FROM public.admin_mfa_challenges
      WHERE token_hash=NEW.mfa_challenge_hash AND admin_id=NEW.admin_id
        AND consumed_at IS NOT NULL AND consumed_at>=v_enabled
        AND expires_at>clock_timestamp()
   ) THEN
     RAISE EXCEPTION 'Segundo fator obrigatorio' USING ERRCODE='23514';
   END IF;
 END IF;
 RETURN NEW;
END;
$f$;
CREATE TRIGGER exigir_mfa_emissao BEFORE INSERT ON public.admin_sessions
 FOR EACH ROW EXECUTE FUNCTION public.exigir_fator_sessao();

CREATE FUNCTION public.revogar_transicao_mfa() RETURNS trigger
 LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
DECLARE v_admin uuid; v_mudou boolean;
BEGIN
 IF TG_OP='INSERT' THEN
   v_admin:=NEW.admin_id; v_mudou:=NEW.enabled_at IS NOT NULL;
 ELSIF TG_OP='DELETE' THEN
   v_admin:=OLD.admin_id; v_mudou:=OLD.enabled_at IS NOT NULL;
 ELSE
   IF NEW.admin_id IS DISTINCT FROM OLD.admin_id THEN
     RAISE EXCEPTION 'Administrador MFA imutavel' USING ERRCODE='23514';
   END IF;
   v_admin:=NEW.admin_id;
   v_mudou:=NEW.enabled_at IS DISTINCT FROM OLD.enabled_at OR
     ((NEW.enabled_at IS NOT NULL OR OLD.enabled_at IS NOT NULL)
       AND NEW.secret_encrypted IS DISTINCT FROM OLD.secret_encrypted);
 END IF;
 IF v_mudou THEN
   UPDATE public.admin_sessions SET revoked_at=clock_timestamp()
     WHERE admin_id=v_admin AND revoked_at IS NULL;
   DELETE FROM public.admin_mfa_challenges WHERE admin_id=v_admin;
 END IF;
 RETURN NULL;
END;
$f$;
CREATE TRIGGER revogar_sessoes_transicao_mfa AFTER INSERT OR UPDATE OR DELETE ON public.admin_mfa
 FOR EACH ROW EXECUTE FUNCTION public.revogar_transicao_mfa();

CREATE OR REPLACE FUNCTION public.finalizar_desafio_totp(p_hash text,p_admin uuid,p_step bigint)
 RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN
   RAISE EXCEPTION 'Transicao MFA requer READ COMMITTED' USING ERRCODE='25001';
 END IF;
 PERFORM pg_advisory_xact_lock(31003,1);
 PERFORM 1 FROM public.admin_mfa WHERE admin_id=p_admin AND enabled_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.admin_mfa_challenges WHERE token_hash=p_hash AND admin_id=p_admin AND consumed_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF NOT public.consumir_passo_mfa(p_admin,p_step) THEN RETURN false; END IF;
 IF NOT public.consumir_desafio_mfa(p_hash,p_admin) THEN RAISE EXCEPTION 'Desafio indisponível'; END IF;
 RETURN true;
END;
$f$;
CREATE OR REPLACE FUNCTION public.criar_sessao_totp(p_hash text,p_admin uuid,p_step bigint)
 RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $f$
DECLARE v_sid uuid;
BEGIN
 IF public.finalizar_desafio_totp(p_hash,p_admin,p_step) IS DISTINCT FROM true THEN RETURN NULL; END IF;
 INSERT INTO public.admin_sessions(admin_id,expires_at,mfa_challenge_hash)
 VALUES(p_admin,clock_timestamp()+interval '8 hours',p_hash) RETURNING id INTO v_sid;
 RETURN v_sid;
END;
$f$;
REVOKE ALL ON FUNCTION public.travar_transicao_mfa(),public.exigir_fator_sessao(),public.revogar_transicao_mfa(),public.finalizar_desafio_totp(text,uuid,bigint),public.criar_sessao_totp(text,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.travar_transicao_mfa(),public.exigir_fator_sessao(),public.revogar_transicao_mfa(),public.finalizar_desafio_totp(text,uuid,bigint),public.criar_sessao_totp(text,uuid,bigint) TO service_role;
-- O service_role permanece confiavel e privilegiado; nao expor sua chave.
COMMIT;
