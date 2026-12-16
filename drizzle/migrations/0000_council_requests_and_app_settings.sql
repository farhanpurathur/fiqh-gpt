-- Fatwa council requests (human-in-the-loop fallback)
CREATE TABLE public.council_requests (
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
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX council_requests_user_idx ON public.council_requests (user_id, created_at DESC);

GRANT SELECT, INSERT ON public.council_requests TO authenticated;
GRANT ALL ON public.council_requests TO service_role;

ALTER TABLE public.council_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users insert their own council requests"
  ON public.council_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users read their own council requests"
  ON public.council_requests FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update council requests"
  ON public.council_requests FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete council requests"
  ON public.council_requests FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

ALTER PUBLICATION supabase_realtime ADD TABLE public.council_requests;
ALTER TABLE public.council_requests REPLICA IDENTITY FULL;

-- Admin-managed runtime settings such as the AI API key. Server-role only.
CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
