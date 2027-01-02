alter table public.cash_movements
  add column if not exists currency text not null default 'GNF',
  add column if not exists currency_amount numeric(15, 2),
  add column if not exists exchange_rate numeric(15, 2);

update public.cash_movements
set currency_amount = coalesce(currency_amount, amount),
    exchange_rate = coalesce(exchange_rate, 1)
where currency_amount is null
   or exchange_rate is null;
