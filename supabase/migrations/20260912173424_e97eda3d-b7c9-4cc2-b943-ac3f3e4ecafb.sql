-- Council directory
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

GRANT SELECT ON public.councils TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.councils TO authenticated;
GRANT ALL ON public.councils TO service_role;
ALTER TABLE public.councils ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS councils_public_read ON public.councils;
CREATE POLICY councils_public_read ON public.councils
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS councils_admin_write ON public.councils;
CREATE POLICY councils_admin_write ON public.councils
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Extra council request columns
ALTER TABLE public.council_requests
  ADD COLUMN IF NOT EXISTS council_id uuid REFERENCES public.councils(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS council_name text,
  ADD COLUMN IF NOT EXISTS council_scope text,
  ADD COLUMN IF NOT EXISTS location text;

-- Firms (business zakat workspaces)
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

CREATE INDEX IF NOT EXISTS firm_members_firm_idx ON public.firm_members (firm_id);
CREATE INDEX IF NOT EXISTS firm_members_user_idx ON public.firm_members (user_id);
CREATE INDEX IF NOT EXISTS firm_owners_firm_idx ON public.firm_owners (firm_id);
CREATE INDEX IF NOT EXISTS zakat_runs_firm_idx ON public.zakat_runs (firm_id, created_at DESC);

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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.firms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.firm_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.firm_owners TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.zakat_runs TO authenticated;
GRANT ALL ON public.firms TO service_role;
GRANT ALL ON public.firm_members TO service_role;
GRANT ALL ON public.firm_owners TO service_role;
GRANT ALL ON public.zakat_runs TO service_role;

ALTER TABLE public.firms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.firm_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.firm_owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zakat_runs ENABLE ROW LEVEL SECURITY;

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

-- Saved external tool connections, per user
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

CREATE INDEX IF NOT EXISTS mcp_connections_user_idx ON public.mcp_connections (user_id, updated_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mcp_connections TO authenticated;
GRANT ALL ON public.mcp_connections TO service_role;
ALTER TABLE public.mcp_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mcp_connections_own_all ON public.mcp_connections;
CREATE POLICY mcp_connections_own_all ON public.mcp_connections
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS mcp_connections_touch ON public.mcp_connections;
CREATE TRIGGER mcp_connections_touch BEFORE UPDATE ON public.mcp_connections
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- app_settings is server-only on purpose, but keep an explicit deny-all policy
DROP POLICY IF EXISTS app_settings_no_access ON public.app_settings;
CREATE POLICY app_settings_no_access ON public.app_settings
  FOR SELECT TO authenticated USING (false);

-- Helper functions should not be callable by anonymous visitors
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_personal_memory() FROM PUBLIC, anon, authenticated;