-- This project does not auto-grant table privileges. Grant only to service_role (server-side secret key).
-- anon/authenticated intentionally get nothing: all browser access goes through the app's server routes.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.debates, public.turns, public.verdicts, public.stances, public.votes to service_role;
