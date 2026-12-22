-- Destino EXCLUSIVAMENTE descartável, cluster local sem túnel.
-- Executar depois de validar manifesto, catálogo, identidade e confirmação.
-- Nunca usar CASCADE ou --clean; se houver qualquer objeto, falhar.
DO $pre$
BEGIN
 IF current_setting('cluster_name') IS DISTINCT FROM 'amar_angola_isolado'
 OR current_database() !~ '^amar_angola_teste_[a-z0-9_]+$'
 OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet THEN
  RAISE EXCEPTION 'Instância descartável local obrigatória';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_tables WHERE schemaname='public') THEN
  RAISE EXCEPTION 'Schema public não vazio';
 END IF;
 -- O pg_dump filtrado por public + extensão pode não incluir o schema
 -- externo onde o pgcrypto foi instalado. O destino deve estar limpo:
 -- CREATE EXTENSION IF NOT EXISTS não deve aceitar uma instalação prévia.
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_extension WHERE extname='pgcrypto') THEN
  RAISE EXCEPTION 'pgcrypto já instalado no destino; use banco descartável limpo';
 END IF;
 CREATE SCHEMA IF NOT EXISTS extensions;
 DROP SCHEMA IF EXISTS public RESTRICT;
END;
$pre$;
