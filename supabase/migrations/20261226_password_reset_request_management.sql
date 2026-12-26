drop policy if exists "super_admin_update_password_reset_requests"
  on public.password_reset_requests;

create policy "super_admin_update_password_reset_requests"
  on public.password_reset_requests
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'super_admin'
    )
  )
  with check (
    exists (
      select 1
      from public.profiles
      where profiles.id = auth.uid()
        and profiles.role = 'super_admin'
    )
  );

drop policy if exists "super_admin_select_shops"
  on public.shops;

create policy "super_admin_select_shops"
  on public.shops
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
