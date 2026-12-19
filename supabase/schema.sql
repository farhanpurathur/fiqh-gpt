-- =====================================================================
-- FiqhGPT — complete database schema (safe to run any number of times)
-- =====================================================================
-- Paste this whole file into the SQL editor of the backend and run it.
-- Every statement is idempotent: existing objects are reused, missing
-- objects are created, and nothing is dropped or overwritten with data
-- loss. Running it twice produces no errors.
-- ---------------------------------------------------------------------

-- 0. Allow helper functions to be created before the tables they read.
-- Without this the database checks each function body immediately and
-- stops with: relation "public.user_roles" does not exist.
SET check_function_bodies = off;


-- 1. Extensions -------------------------------------------------------
-- Hosted backends already ship the "extensions" schema and usually both
-- extensions, and the SQL editor role may not be allowed to create them.
-- Anything already present is left untouched instead of raising an error.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    CREATE SCHEMA extensions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    CREATE EXTENSION vector WITH SCHEMA extensions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    CREATE EXTENSION pg_trgm WITH SCHEMA extensions;
  END IF;
END$$;

-- 2. Role enum --------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t
                 JOIN pg_namespace n ON n.oid = t.typnamespace
                 WHERE t.typname = 'app_role' AND n.nspname = 'public') THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
  END IF;
END$$;

-- 3. Helper functions (created before any policy that calls them) ------
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
                 WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public
AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE OR REPLACE FUNCTION public.normalize_arabic(input text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path = public, extensions
AS $$
  SELECT lower(
    regexp_replace(
      translate(
        regexp_replace(input, '[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]', '', 'g'),
        'أإآٱىئؤةﻻ', 'ااااييوه ل'
      ),
      '\s+', ' ', 'g'
    )
  );
$$;

-- 4. Tables -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  display_name text,
  memory_enabled boolean DEFAULT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE IF NOT EXISTS public.admin_emails (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New chat',
  mode text NOT NULL DEFAULT 'fatwa',
  school text NOT NULL DEFAULT 'general',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  title_arabic text,
  author text,
  school text NOT NULL DEFAULT 'general',
  topic text NOT NULL DEFAULT 'general',
  language text NOT NULL DEFAULT 'ar',
  file_url text,
  file_public_id text,
  file_type text,
  status text NOT NULL DEFAULT 'pending',
  status_message text,
  passage_count integer NOT NULL DEFAULT 0,
  notes text,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.book_passages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  school text NOT NULL DEFAULT 'general',
  topic text NOT NULL DEFAULT 'general',
  chapter text,
  page_label text,
  position integer NOT NULL DEFAULT 0,
  content text NOT NULL,
  content_norm text,
  embedding extensions.vector(3072),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zakat_settings (
  key text PRIMARY KEY,
  value numeric NOT NULL,
  unit text,
  label text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  mode text NOT NULL,
  school text,
  question text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.councils (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  name_arabic text,
  manhaj text NOT NULL DEFAULT 'general',
  madhab text NOT NULL DEFAULT 'general',
  scope text NOT NULL DEFAULT 'national',
  country text,
  region text,
  city text,
  website text,
  email text,
  phone text,
  members text,
  languages text,
  description text,
  verified boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.council_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  email text NOT NULL,
  title text NOT NULL,
  content text NOT NULL,
  school text NOT NULL DEFAULT 'general',
  status text NOT NULL DEFAULT 'pending',
  reply text,
  answered_at timestamptz,
  council_id uuid REFERENCES public.councils(id) ON DELETE SET NULL,
  council_name text,
  council_scope text,
  location text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.council_requests
  ADD COLUMN IF NOT EXISTS council_id uuid REFERENCES public.councils(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS council_name text,
  ADD COLUMN IF NOT EXISTS council_scope text,
  ADD COLUMN IF NOT EXISTS location text;

CREATE TABLE IF NOT EXISTS public.firms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  business_type text NOT NULL DEFAULT 'general',
  school text NOT NULL DEFAULT 'general',
  currency text NOT NULL DEFAULT 'INR',
  calendar text NOT NULL DEFAULT 'hijri',
  nisab_basis text NOT NULL DEFAULT 'silver',
  hawl_start date NOT NULL DEFAULT current_date,
  next_hawl_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.firm_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES public.firms(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'member',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.firm_owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES public.firms(id) ON DELETE CASCADE,
  name text NOT NULL,
  share_percent numeric NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.zakat_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES public.firms(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  label text NOT NULL DEFAULT 'Zakat run',
  status text NOT NULL DEFAULT 'draft',
  currency text NOT NULL DEFAULT 'INR',
  calendar text NOT NULL DEFAULT 'hijri',
  nisab_basis text NOT NULL DEFAULT 'silver',
  period_start date,
  period_end date,
  inputs jsonb NOT NULL DEFAULT '{}'::jsonb,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  splits jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mcp_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  app_id text NOT NULL,
  name text NOT NULL,
  url text NOT NULL,
  token text,
  state text NOT NULL DEFAULT 'connected',
  tool_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

CREATE TABLE IF NOT EXISTS public.signup_otps (
  email text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  otp_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  last_sent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Indexes ----------------------------------------------------------
CREATE INDEX IF NOT EXISTS messages_conversation_idx
  ON public.messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS conversations_user_idx
  ON public.conversations (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS book_passages_book_idx
  ON public.book_passages (book_id, position);
CREATE INDEX IF NOT EXISTS book_passages_pending_idx
  ON public.book_passages (book_id, position)
  WHERE embedding IS NULL;
CREATE INDEX IF NOT EXISTS book_passages_filter_idx
  ON public.book_passages (school, topic);
CREATE INDEX IF NOT EXISTS book_passages_trgm_idx
  ON public.book_passages USING gin (content_norm extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS council_requests_user_idx
  ON public.council_requests (user_id, created_at DESC);

-- 6. Triggers ---------------------------------------------------------
DROP TRIGGER IF EXISTS books_touch ON public.books;
CREATE TRIGGER books_touch BEFORE UPDATE ON public.books
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS conversations_touch ON public.conversations;
CREATE TRIGGER conversations_touch BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS council_requests_touch ON public.council_requests;
CREATE TRIGGER council_requests_touch BEFORE UPDATE ON public.council_requests
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- New sign-ups get a profile, the user role, and admin when listed -----
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (NEW.id, NEW.email,
          COALESCE(NEW.raw_user_meta_data->>'display_name',
                   split_part(COALESCE(NEW.email, ''), '@', 1)))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user') ON CONFLICT DO NOTHING;

  IF EXISTS (SELECT 1 FROM public.admin_emails ae
             WHERE lower(ae.email) = lower(COALESCE(NEW.email, ''))) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- The sign-up trigger lives on an auth table. Some SQL roles are not allowed
-- to touch it, so a refusal is reported as a notice instead of stopping the run.
DO $$
BEGIN
  BEGIN
    DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
    CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'Skipped the sign-up trigger: this role may not change auth.users.';
  END;
END$$;

-- 7. Grants (required — RLS alone is not enough) ----------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations   TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages        TO authenticated;
GRANT SELECT, UPDATE                 ON public.profiles        TO authenticated;
GRANT SELECT                         ON public.user_roles      TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_emails    TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.books           TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.book_passages   TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.zakat_settings  TO authenticated;
GRANT SELECT                         ON public.usage_events    TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.council_requests TO authenticated;

GRANT SELECT ON public.books          TO anon;
GRANT SELECT ON public.book_passages  TO anon;
GRANT SELECT ON public.zakat_settings TO anon;

GRANT ALL ON public.profiles         TO service_role;
GRANT ALL ON public.user_roles       TO service_role;
GRANT ALL ON public.admin_emails     TO service_role;
GRANT ALL ON public.conversations    TO service_role;
GRANT ALL ON public.messages         TO service_role;
GRANT ALL ON public.books            TO service_role;
GRANT ALL ON public.book_passages    TO service_role;
GRANT ALL ON public.zakat_settings   TO service_role;
GRANT ALL ON public.usage_events     TO service_role;
GRANT ALL ON public.council_requests TO service_role;
GRANT ALL ON public.app_settings     TO service_role;
REVOKE ALL ON TABLE public.app_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.signup_otps  FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.signup_otps      TO service_role;

-- 8. Row level security -----------------------------------------------
ALTER TABLE public.profiles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_emails     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_passages    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zakat_settings   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_events     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.council_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.signup_otps      ENABLE ROW LEVEL SECURITY;

-- Policies are dropped first so the script can be re-run safely.
DROP POLICY IF EXISTS profiles_own_select ON public.profiles;
CREATE POLICY profiles_own_select ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS profiles_own_update ON public.profiles;
CREATE POLICY profiles_own_update ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS user_roles_own_select ON public.user_roles;
CREATE POLICY user_roles_own_select ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS admin_emails_admin_all ON public.admin_emails;
CREATE POLICY admin_emails_admin_all ON public.admin_emails
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS conversations_own_all ON public.conversations;
CREATE POLICY conversations_own_all ON public.conversations
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS messages_own_all ON public.messages;
CREATE POLICY messages_own_all ON public.messages
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS books_public_read ON public.books;
CREATE POLICY books_public_read ON public.books
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS books_admin_write ON public.books;
CREATE POLICY books_admin_write ON public.books
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS passages_public_read ON public.book_passages;
CREATE POLICY passages_public_read ON public.book_passages
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS passages_admin_write ON public.book_passages;
CREATE POLICY passages_admin_write ON public.book_passages
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS zakat_public_read ON public.zakat_settings;
CREATE POLICY zakat_public_read ON public.zakat_settings
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS zakat_admin_write ON public.zakat_settings;
CREATE POLICY zakat_admin_write ON public.zakat_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS usage_admin_read ON public.usage_events;
CREATE POLICY usage_admin_read ON public.usage_events
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users insert their own council requests" ON public.council_requests;
CREATE POLICY "Users insert their own council requests" ON public.council_requests
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read their own council requests" ON public.council_requests;
CREATE POLICY "Users read their own council requests" ON public.council_requests
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins update council requests" ON public.council_requests;
CREATE POLICY "Admins update council requests" ON public.council_requests
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins delete council requests" ON public.council_requests;
CREATE POLICY "Admins delete council requests" ON public.council_requests
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Personal intelligence: per-user stored personal facts for personalized chat.
CREATE TABLE IF NOT EXISTS public.personal_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL,
  value text NOT NULL,
  category text,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, label)
);

CREATE INDEX IF NOT EXISTS personal_memory_user_idx
  ON public.personal_memory (user_id, updated_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.personal_memory TO authenticated;
GRANT ALL ON public.personal_memory TO service_role;

ALTER TABLE public.personal_memory ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS personal_memory_own_select ON public.personal_memory;
CREATE POLICY personal_memory_own_select ON public.personal_memory
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS personal_memory_own_insert ON public.personal_memory;
CREATE POLICY personal_memory_own_insert ON public.personal_memory
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS personal_memory_own_update ON public.personal_memory;
CREATE POLICY personal_memory_own_update ON public.personal_memory
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS personal_memory_own_delete ON public.personal_memory;
CREATE POLICY personal_memory_own_delete ON public.personal_memory
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.touch_personal_memory()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS personal_memory_touch ON public.personal_memory;
CREATE TRIGGER personal_memory_touch BEFORE UPDATE ON public.personal_memory
  FOR EACH ROW EXECUTE FUNCTION public.touch_personal_memory();

-- app_settings is server-only on purpose, keep an explicit deny-all policy.
DROP POLICY IF EXISTS app_settings_no_access ON public.app_settings;
CREATE POLICY app_settings_no_access ON public.app_settings
  FOR SELECT TO authenticated USING (false);

-- Councils, firms, zakat runs, and MCP connections ----------------------
CREATE INDEX IF NOT EXISTS firm_members_firm_idx ON public.firm_members (firm_id);
CREATE INDEX IF NOT EXISTS firm_members_user_idx ON public.firm_members (user_id);
CREATE INDEX IF NOT EXISTS firm_owners_firm_idx ON public.firm_owners (firm_id);
CREATE INDEX IF NOT EXISTS zakat_runs_firm_idx ON public.zakat_runs (firm_id, created_at DESC);
CREATE INDEX IF NOT EXISTS mcp_connections_user_idx ON public.mcp_connections (user_id, updated_at DESC);

CREATE OR REPLACE FUNCTION public.firm_member_of(_user_id uuid, _firm_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.firms f
    WHERE f.id = _firm_id AND f.owner_id = _user_id
  ) OR EXISTS (
    SELECT 1 FROM public.firm_members m
    WHERE m.firm_id = _firm_id AND m.user_id = _user_id AND m.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION public.firm_member_of(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.firm_member_of(uuid, uuid) TO authenticated, service_role;

DROP TRIGGER IF EXISTS firms_touch ON public.firms;
CREATE TRIGGER firms_touch BEFORE UPDATE ON public.firms
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS mcp_connections_touch ON public.mcp_connections;
CREATE TRIGGER mcp_connections_touch BEFORE UPDATE ON public.mcp_connections
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

GRANT SELECT ON public.councils TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.councils TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.firms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.firm_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.firm_owners TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.zakat_runs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mcp_connections TO authenticated;

GRANT ALL ON public.councils TO service_role;
GRANT ALL ON public.firms TO service_role;
GRANT ALL ON public.firm_members TO service_role;
GRANT ALL ON public.firm_owners TO service_role;
GRANT ALL ON public.zakat_runs TO service_role;
GRANT ALL ON public.mcp_connections TO service_role;

ALTER TABLE public.councils ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.firms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.firm_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.firm_owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zakat_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mcp_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS councils_public_read ON public.councils;
CREATE POLICY councils_public_read ON public.councils
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS councils_admin_write ON public.councils;
CREATE POLICY councils_admin_write ON public.councils
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS firms_member_read ON public.firms;
CREATE POLICY firms_member_read ON public.firms
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.firm_member_of(auth.uid(), id));

DROP POLICY IF EXISTS firms_owner_insert ON public.firms;
CREATE POLICY firms_owner_insert ON public.firms
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS firms_owner_update ON public.firms;
CREATE POLICY firms_owner_update ON public.firms
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS firms_owner_delete ON public.firms;
CREATE POLICY firms_owner_delete ON public.firms
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS firm_members_read ON public.firm_members;
CREATE POLICY firm_members_read ON public.firm_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.firm_member_of(auth.uid(), firm_id));

DROP POLICY IF EXISTS firm_members_manage ON public.firm_members;
CREATE POLICY firm_members_manage ON public.firm_members
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.firms f WHERE f.id = firm_id AND f.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.firms f WHERE f.id = firm_id AND f.owner_id = auth.uid()));

DROP POLICY IF EXISTS firm_owners_member_all ON public.firm_owners;
CREATE POLICY firm_owners_member_all ON public.firm_owners
  FOR ALL TO authenticated
  USING (public.firm_member_of(auth.uid(), firm_id))
  WITH CHECK (public.firm_member_of(auth.uid(), firm_id));

DROP POLICY IF EXISTS zakat_runs_member_all ON public.zakat_runs;
CREATE POLICY zakat_runs_member_all ON public.zakat_runs
  FOR ALL TO authenticated
  USING (public.firm_member_of(auth.uid(), firm_id))
  WITH CHECK (public.firm_member_of(auth.uid(), firm_id));

DROP POLICY IF EXISTS mcp_connections_own_all ON public.mcp_connections;
CREATE POLICY mcp_connections_own_all ON public.mcp_connections
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Normalize Arabic text automatically on book_passages write
CREATE OR REPLACE FUNCTION public.normalize_book_passage()
RETURNS trigger LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF NEW.content_norm IS NULL OR (TG_OP = 'UPDATE' AND NEW.content IS DISTINCT FROM OLD.content) THEN
    NEW.content_norm := public.normalize_arabic(NEW.content);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS book_passages_norm ON public.book_passages;
CREATE TRIGGER book_passages_norm BEFORE INSERT OR UPDATE ON public.book_passages
  FOR EACH ROW EXECUTE FUNCTION public.normalize_book_passage();

-- Fast batch embedding update for indexing (one RPC call per 100-200 passages)
CREATE OR REPLACE FUNCTION public.batch_update_passage_embeddings(
  p_ids uuid[],
  p_embeddings text[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
SET statement_timeout = '60s'
AS $$
DECLARE
  updated_count integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') AND current_setting('role', true) <> 'service_role' THEN
    RAISE EXCEPTION 'Only an administrator can update passage embeddings.';
  END IF;

  WITH rows AS (
    SELECT unnest(p_ids) AS id, unnest(p_embeddings) AS emb
  )
  UPDATE public.book_passages bp
  SET embedding = r.emb::extensions.vector
  FROM rows r
  WHERE bp.id = r.id AND r.emb IS NOT NULL;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

REVOKE ALL ON FUNCTION public.batch_update_passage_embeddings(uuid[], text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.batch_update_passage_embeddings(uuid[], text[]) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_personal_memory() FROM PUBLIC, anon, authenticated;

-- 9. Hybrid Arabic search ---------------------------------------------
DROP FUNCTION IF EXISTS public.match_book_passages(extensions.vector, text, text[], text[], integer);

CREATE OR REPLACE FUNCTION public.match_book_passages(
  query_embedding extensions.vector,
  query_text text,
  p_schools text[],
  p_topics text[],
  match_count integer DEFAULT 8,
  p_book_ids uuid[] DEFAULT NULL
)
RETURNS TABLE (
  id uuid, book_id uuid, book_title text, book_author text, school text,
  topic text, chapter text, page_label text, content text, score double precision
)
LANGUAGE sql STABLE SET search_path = public, extensions
AS $$
  WITH q AS (SELECT public.normalize_arabic(COALESCE(query_text, '')) AS nq),
  semantic AS (
    SELECT p.id,
           1 - (p.embedding::extensions.halfvec(3072) <=> query_embedding::extensions.halfvec(3072)) AS s
    FROM public.book_passages p
    WHERE p.embedding IS NOT NULL
      AND (p_schools IS NULL OR p.school = ANY (p_schools))
      AND (p_topics  IS NULL OR p.topic  = ANY (p_topics))
      AND (p_book_ids IS NULL OR p.book_id = ANY (p_book_ids))
    ORDER BY p.embedding::extensions.halfvec(3072) <=> query_embedding::extensions.halfvec(3072)
    LIMIT match_count * 4
  ),
  lexical AS (
    SELECT p.id,
           ts_rank(to_tsvector('simple', p.content_norm),
                   plainto_tsquery('simple', (SELECT nq FROM q))) AS s
    FROM public.book_passages p
    WHERE (SELECT nq FROM q) <> ''
      AND to_tsvector('simple', p.content_norm) @@ plainto_tsquery('simple', (SELECT nq FROM q))
      AND (p_schools IS NULL OR p.school = ANY (p_schools))
      AND (p_topics  IS NULL OR p.topic  = ANY (p_topics))
      AND (p_book_ids IS NULL OR p.book_id = ANY (p_book_ids))
    ORDER BY s DESC
    LIMIT match_count * 4
  ),
  merged AS (
    SELECT COALESCE(sm.id, lx.id) AS id,
           COALESCE(sm.s, 0) * 0.7 + LEAST(COALESCE(lx.s, 0) * 4, 1) * 0.3 AS score
    FROM semantic sm FULL OUTER JOIN lexical lx ON sm.id = lx.id
  )
  SELECT p.id, p.book_id, b.title, b.author, p.school, p.topic, p.chapter,
         p.page_label, p.content, m.score
  FROM merged m
  JOIN public.book_passages p ON p.id = m.id
  JOIN public.books b ON b.id = p.book_id
  ORDER BY m.score DESC
  LIMIT match_count;
$$;

-- 10. Live updates (add tables to the realtime feed only once) --------
DO $$
DECLARE t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['conversations','messages','books','zakat_settings',
                             'usage_events','council_requests'] LOOP
      IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                     WHERE pubname = 'supabase_realtime'
                       AND schemaname = 'public' AND tablename = t) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      END IF;
      EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', t);
    END LOOP;
  END IF;
END$$;

-- 11. Starting zakat values (never overwrites your edited numbers) ----
INSERT INTO public.zakat_settings (key, value, unit, label) VALUES
  ('nisab_gold_grams',    85,   'g',        'Gold nisab'),
  ('nisab_silver_grams',  595,  'g',        'Silver nisab'),
  ('gold_price_per_gram', 6500, 'currency', 'Gold price per gram'),
  ('silver_price_per_gram', 80, 'currency', 'Silver price per gram'),
  ('zakat_rate',          0.025,'ratio',    'Zakat rate on wealth'),
  ('fitr_per_person',     300,  'currency', 'Zakat al-fitr per person')
ON CONFLICT (key) DO NOTHING;

-- 12. Default administrator --------------------------------------------
INSERT INTO public.admin_emails (email) VALUES ('shafiefiqhiuac@gmail.com')
  ON CONFLICT (email) DO NOTHING;
INSERT INTO public.user_roles (user_id, role)
  SELECT id, 'admin' FROM auth.users WHERE lower(email) = 'shafiefiqhiuac@gmail.com'
  ON CONFLICT DO NOTHING;
