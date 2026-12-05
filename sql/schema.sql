-- =====================================================================
-- DEPRECATED: this project now uses Firebase Firestore. This Supabase schema
-- is retained only as a reference for exporting/migrating legacy records.
-- Do not run this file to configure the current website.
-- Public: read-only. Only users with app_metadata.role = 'admin' may write.
-- =====================================================================

create table if not exists public.castes (
  id         bigint generated always as identity primary key,
  name_hi    text not null,
  name_en    text,
  created_at timestamptz not null default now()
);

create table if not exists public.gotras (
  id         bigint generated always as identity primary key,
  caste_id   bigint not null references public.castes(id) on delete restrict,
  name_hi    text not null,
  name_en    text,
  created_at timestamptz not null default now()
);

create table if not exists public.people (
  id         bigint generated always as identity primary key,
  gotra_id   bigint not null references public.gotras(id) on delete restrict,
  father_id  bigint references public.people(id) on delete restrict,
  name_hi    text not null,
  name_en    text,
  generation int  not null default 1,          -- auto-derived from father
  tree_no    text,                              -- e.g. '1.2.1'
  notes      text,
  created_at timestamptz not null default now()
);

create index if not exists idx_gotras_caste  on public.gotras(caste_id);
create index if not exists idx_people_gotra  on public.people(gotra_id);
create index if not exists idx_people_father on public.people(father_id);
create index if not exists idx_people_gotra_generation_id on public.people(gotra_id, generation, id);

-- ---------------------------------------------------------------------
-- Row Level Security: anonymous visitors may read; only signed-in
-- admins may write.
-- ---------------------------------------------------------------------
alter table public.castes enable row level security;
alter table public.gotras enable row level security;
alter table public.people enable row level security;

create or replace function public.is_family_admin()
returns boolean
language sql stable
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin';
$$;
grant execute on function public.is_family_admin() to anon, authenticated;

do $$
declare existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public' and tablename in ('castes', 'gotras', 'people')
  loop
    execute format('drop policy %I on %I.%I',
      existing_policy.policyname, existing_policy.schemaname, existing_policy.tablename);
  end loop;
end $$;

revoke all on table public.castes, public.gotras, public.people from public, anon, authenticated;
grant select on table public.castes, public.gotras, public.people to anon, authenticated;
grant insert, update, delete on table public.castes, public.gotras, public.people to authenticated;
grant usage, select on sequence public.castes_id_seq, public.gotras_id_seq, public.people_id_seq to authenticated;

drop policy if exists "public read castes" on public.castes;
create policy "public read castes" on public.castes for select to anon, authenticated using (true);
drop policy if exists "public read gotras" on public.gotras;
create policy "public read gotras" on public.gotras for select to anon, authenticated using (true);
drop policy if exists "public read people" on public.people;
create policy "public read people" on public.people for select to anon, authenticated using (true);

drop policy if exists "admin write castes" on public.castes;
create policy "admin write castes" on public.castes for all to authenticated using (public.is_family_admin()) with check (public.is_family_admin());
drop policy if exists "admin write gotras" on public.gotras;
create policy "admin write gotras" on public.gotras for all to authenticated using (public.is_family_admin()) with check (public.is_family_admin());
drop policy if exists "admin write people" on public.people;
create policy "admin write people" on public.people for all to authenticated using (public.is_family_admin()) with check (public.is_family_admin());

-- Audit all table changes; only admins can read the audit trail.
create table if not exists public.family_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  operation text not null,
  table_name text not null,
  row_id bigint,
  old_data jsonb,
  new_data jsonb,
  actor_email text,
  created_at timestamptz not null default now()
);
alter table public.family_audit_log add column if not exists actor_email text;
create index if not exists idx_family_audit_created_at on public.family_audit_log(created_at desc);
alter table public.family_audit_log enable row level security;
revoke all on table public.family_audit_log from public, anon, authenticated;
grant select on table public.family_audit_log to authenticated;
do $$
declare existing_policy record;
begin
  for existing_policy in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'family_audit_log'
  loop
    execute format('drop policy %I on public.family_audit_log', existing_policy.policyname);
  end loop;
end $$;
drop policy if exists "admin read family audit" on public.family_audit_log;
create policy "admin read family audit" on public.family_audit_log
  for select to authenticated using (public.is_family_admin());

create or replace function public.fn_audit_family_changes()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  changed_id bigint;
  before_row jsonb;
  after_row jsonb;
begin
  if tg_op = 'INSERT' then
    changed_id := new.id;
    after_row := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    changed_id := old.id;
    before_row := to_jsonb(old);
  else
    changed_id := new.id;
    before_row := to_jsonb(old);
    after_row := to_jsonb(new);
  end if;
  insert into public.family_audit_log(actor_id, operation, table_name, row_id, old_data, new_data, actor_email)
  values (auth.uid(), tg_op, tg_table_name, changed_id, before_row, after_row, auth.jwt() ->> 'email');
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists trg_audit_castes on public.castes;
create trigger trg_audit_castes after insert or update or delete on public.castes
  for each row execute function public.fn_audit_family_changes();
drop trigger if exists trg_audit_gotras on public.gotras;
create trigger trg_audit_gotras after insert or update or delete on public.gotras
  for each row execute function public.fn_audit_family_changes();
drop trigger if exists trg_audit_people on public.people;
create trigger trg_audit_people after insert or update or delete on public.people
  for each row execute function public.fn_audit_family_changes();

-- ---------------------------------------------------------------------
-- Data rule: a person with children cannot be deleted.
-- The UI also checks this, the trigger is the enforcement of record.
-- ---------------------------------------------------------------------
create or replace function public.fn_block_parent_delete()
returns trigger language plpgsql as $$
begin
  if exists (select 1 from public.people c where c.father_id = old.id) then
    raise exception 'HAS_CHILDREN';
  end if;
  return old;
end $$;

drop trigger if exists trg_people_block_parent_delete on public.people;
create trigger trg_people_block_parent_delete
  before delete on public.people
  for each row execute function public.fn_block_parent_delete();

-- ---------------------------------------------------------------------
-- Data rule: generation and gotra are always derived from the father.
-- Root ancestors (father_id is null) get generation 1.
-- Every insert/update is synchronized, including rows imported from CSV.
-- ---------------------------------------------------------------------
create or replace function public.fn_sync_lineage()
returns trigger language plpgsql as $$
declare f public.people;
begin
  if new.id is not null and new.father_id is not null and new.father_id = new.id then
    raise exception 'SELF_FATHER';
  end if;
  if new.father_id is not null and new.id is not null and exists (
    with recursive descendants(id) as (
      select id from public.people where father_id = new.id
      union
      select child.id from public.people child
      join descendants parent on child.father_id = parent.id
    )
    select 1 from descendants where id = new.father_id
  ) then
    raise exception 'FATHER_CYCLE';
  end if;
  if new.father_id is not null then
    select * into f from public.people where id = new.father_id;
    if f.id is null then raise exception 'FATHER_NOT_FOUND'; end if;
    new.gotra_id   := f.gotra_id;          -- gotra follows the father
    new.generation := f.generation + 1;    -- generation follows the father
  else
    new.generation := 1;
  end if;
  return new;
end $$;

drop trigger if exists trg_people_lineage on public.people;
create trigger trg_people_lineage
  before insert or update of father_id, gotra_id, generation on public.people
  for each row execute function public.fn_sync_lineage();

create or replace function public.fn_propagate_lineage()
returns trigger language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  if old.gotra_id is distinct from new.gotra_id or old.generation is distinct from new.generation then
    update public.people child
    set gotra_id = new.gotra_id, generation = new.generation + 1
    where child.father_id = new.id
      and (child.gotra_id is distinct from new.gotra_id
        or child.generation is distinct from new.generation + 1);
  end if;
  return new;
end $$;

drop trigger if exists trg_people_propagate_lineage on public.people;
create trigger trg_people_propagate_lineage
  after update of father_id, gotra_id, generation on public.people
  for each row execute function public.fn_propagate_lineage();

-- Move all direct children to a corrected father and recalculate every
-- descendant's gotra/generation through the lineage triggers above.
create or replace function public.reassign_children(p_old_father_id bigint, p_new_father_id bigint)
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  changed_rows integer;
begin
  if not public.is_family_admin() then
    raise exception 'ADMIN_REQUIRED';
  end if;
  if p_old_father_id = p_new_father_id then
    raise exception 'SAME_FATHER';
  end if;
  if p_new_father_id is not null then
    if not exists (select 1 from public.people where id = p_new_father_id) then
      raise exception 'FATHER_NOT_FOUND';
    end if;
    if exists (
      with recursive descendants(id) as (
        select id from public.people where father_id = p_old_father_id
        union
        select child.id from public.people child
        join descendants parent on child.father_id = parent.id
      )
      select 1 from descendants where id = p_new_father_id
    ) then
      raise exception 'FATHER_CYCLE';
    end if;
  end if;

  update public.people set father_id = p_new_father_id
  where father_id = p_old_father_id;
  get diagnostics changed_rows = row_count;
  return changed_rows;
end $$;
revoke all on function public.reassign_children(bigint, bigint) from public, anon;
grant execute on function public.reassign_children(bigint, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- Admin users: create an Auth user, then set app_metadata.role='admin'
-- using a trusted server/admin workflow. Do not use user_metadata; users
-- can edit their own user_metadata. Never expose a service-role key here.
-- ---------------------------------------------------------------------
