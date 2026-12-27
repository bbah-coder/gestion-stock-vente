alter table public.sale_returns
add column if not exists sale_id uuid;

alter table public.sale_returns
add column if not exists invoice_number text;
