alter table public.shops
  add column if not exists currency_rates_updated_by uuid
  references auth.users(id) on delete set null;

comment on column public.shops.currency_rates_updated_by is
  'Supabase Auth user who last updated the currency conversion rates.';
