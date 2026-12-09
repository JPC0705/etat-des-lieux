-- Schéma Supabase de l'application État des lieux.
-- À exécuter une fois dans le projet Supabase : SQL Editor › New query › coller › Run.

-- 1. Données : une ligne par enregistrement (logement, pièce, élément, état des lieux, bail…),
--    contenu en JSON. Chaque ligne appartient au compte connecté.
create table if not exists public.donnees (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tbl text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner, tbl, id)
);
create index if not exists donnees_owner_tbl on public.donnees (owner, tbl);

alter table public.donnees enable row level security;

-- Droits d'accès : les nouveaux projets Supabase n'accordent plus rien par défaut
-- aux tables créées en SQL (sinon « permission denied for table donnees »).
-- Seul un compte connecté y accède ; les règles ci-dessous limitent chacun à ses lignes.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.donnees to authenticated;
revoke all on table public.donnees from anon;

drop policy if exists "lecture de ses données" on public.donnees;
drop policy if exists "ajout de ses données" on public.donnees;
drop policy if exists "modification de ses données" on public.donnees;
drop policy if exists "suppression de ses données" on public.donnees;
create policy "lecture de ses données" on public.donnees for select to authenticated using (owner = auth.uid());
create policy "ajout de ses données" on public.donnees for insert to authenticated with check (owner = auth.uid());
create policy "modification de ses données" on public.donnees for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "suppression de ses données" on public.donnees for delete to authenticated using (owner = auth.uid());

-- Mise à jour en direct entre téléphone et ordinateur
do $$ begin
  alter publication supabase_realtime add table public.donnees;
exception when duplicate_object then null; end $$;

-- 2. Fichiers (photos et PDF signés) : seau privé, un dossier par compte (<id du compte>/…)
insert into storage.buckets (id, name, public)
values ('fichiers', 'fichiers', false)
on conflict (id) do nothing;

drop policy if exists "fichiers : lecture" on storage.objects;
drop policy if exists "fichiers : ajout" on storage.objects;
drop policy if exists "fichiers : modification" on storage.objects;
drop policy if exists "fichiers : suppression" on storage.objects;
create policy "fichiers : lecture" on storage.objects for select to authenticated
  using (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fichiers : ajout" on storage.objects for insert to authenticated
  with check (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fichiers : modification" on storage.objects for update to authenticated
  using (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "fichiers : suppression" on storage.objects for delete to authenticated
  using (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);
