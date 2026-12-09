BEGIN;
CREATE TABLE public.admin_mfa (admin_id uuid PRIMARY KEY REFERENCES public.admins(id) ON DELETE CASCADE, secret_encrypted text NOT NULL CHECK(length(secret_encrypted) BETWEEN 32 AND 4096), enabled_at timestamptz, last_used_step bigint CHECK(last_used_step>=0), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.admin_mfa_recovery (admin_id uuid NOT NULL REFERENCES public.admin_mfa(admin_id) ON DELETE CASCADE, code_hash text NOT NULL CHECK(length(code_hash) BETWEEN 60 AND 256), used_at timestamptz, PRIMARY KEY(admin_id,code_hash));
ALTER TABLE public.admin_mfa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_mfa_recovery ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_mfa,public.admin_mfa_recovery FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.admin_mfa,public.admin_mfa_recovery TO service_role;
COMMIT;