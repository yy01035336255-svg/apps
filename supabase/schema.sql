-- جدول التطبيقات المشترك: صف واحد لكل عنصر، ومربوط بصاحبه.
-- كل مستخدم بيشوف صفوفه هو بس (RLS). التطبيق نفسه بيتفلتر على عمود app.
-- آمن يتشغّل أكتر من مرة.

create table if not exists public.app_items (
  id uuid primary key default gen_random_uuid(),
  app text not null check (char_length(app) between 1 and 60),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);

create index if not exists app_items_app_user_created_idx
  on public.app_items (app, user_id, created_at desc);

alter table public.app_items enable row level security;

drop policy if exists app_items_select_own on public.app_items;
create policy app_items_select_own on public.app_items
  for select to authenticated using (user_id = auth.uid());

drop policy if exists app_items_insert_own on public.app_items;
create policy app_items_insert_own on public.app_items
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists app_items_update_own on public.app_items;
create policy app_items_update_own on public.app_items
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists app_items_delete_own on public.app_items;
create policy app_items_delete_own on public.app_items
  for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.app_items to authenticated;
revoke all on public.app_items from anon;
