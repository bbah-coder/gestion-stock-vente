alter table public.profiles
  add column if not exists email text;

create table if not exists public.password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  username text not null,
  phone text not null,
  subscription_plan text not null,
  monthly_price numeric not null,
  encrypted_password text,
  encryption_iv text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id)
);

create index if not exists password_reset_requests_status_idx
  on public.password_reset_requests(status, requested_at);

create index if not exists password_reset_requests_user_idx
  on public.password_reset_requests(user_id, status);

alter table public.password_reset_requests enable row level security;

drop policy if exists "super_admin_read_password_reset_requests"
  on public.password_reset_requests;

create policy "super_admin_read_password_reset_requests"
  on public.password_reset_requests
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'super_admin'
    )
  );

