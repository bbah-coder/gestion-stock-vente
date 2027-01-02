alter table public.shops
  add column if not exists currency_rates_updated_by_username text;

update public.shops as shop
set currency_rates_updated_by_username = profile.username
from public.profiles as profile
where profile.id = shop.currency_rates_updated_by
  and shop.currency_rates_updated_by_username is null
  and profile.username is not null;

comment on column public.shops.currency_rates_updated_by_username is
  'Username of the user who last updated the currency conversion rates.';
