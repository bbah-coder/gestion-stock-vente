alter table public.shops
  add column if not exists eur_gnf_rate numeric(15, 2),
  add column if not exists usd_gnf_rate numeric(15, 2);
