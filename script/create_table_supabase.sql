/* TABLE CATGORIE*/
create table categories (
    id uuid primary key default gen_random_uuid(),
    shop_id uuid not null,
    name text not null,
    description text,
    created_at timestamp with time zone default now()
);

alter table categories
add constraint categories_shop_id_fkey
foreign key (shop_id)
references shops(id)
on delete cascade;

/*INDEX*/
create index idx_categories_shop_id
on categories(shop_id);

/*Politiques RLS*/

alter table categories enable row level security;

/*POLICY*/
create policy "Users can view categories"
on categories
for select
using (true);

create policy "Users can insert categories"
on categories
for insert
with check (true);

/* TABLE PRODUIT*/
create OR REPLACE table products (
    id uuid primary key default gen_random_uuid(),
    shop_id uuid,
    name text not null,
    price numeric(15,2) default 0,
    wholesale_price numeric(15,2) default 0,
    wholesale_min_qty integer default 0,
    stock integer default 0,
    barcode text,
    image_url text,
    category text,
    sold integer default 0,
    entries integer default 0,
    broken integer default 0,
    expired integer default 0,
    lost integer default 0,
    stolen integer default 0,
    don integer default 0,
    is_archived boolean default false,
    archived_at timestamptz,
    last_sale_at timestamptz,
    promo_percent numeric(5,2) default 0,
    created_by text,
    created_role text,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);

alter table products add constraint products_shop_id_fkey
  foreign key (shop_id)
  references shops(id)
  on delete cascade;

/*INDEX*/
create index idx_products_shop_id
on products(shop_id);

create index idx_products_barcode
on products(barcode);

create index idx_products_category
on products(category);

create index idx_products_updated_at
on products(updated_at);

/*Politiques RLS*/

alter table products enable row level security;

/**********POLICY******************************/
drop policy if exists "products_select_policy"
on products;
/* Afficher les policy */
select
    policyname,
    cmd
from pg_policies
where tablename = 'products';

/* Un uilisateur ne voit que les produits de son magasin*/
create policy "products_select_policy"
on products
for select
to authenticated
using (
    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )
);

/* Un utilisateur ne peut créer un produit que pour son magasin*/
/*****************INSERTION********************************/
create policy "products_insert_policy"
on products
for insert
to authenticated
with check (
    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )
);

/****MODIFICATION****************************/
create policy "products_update_policy"
on products
for update
to authenticated
using (
    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )
)
with check (
    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )
);

/*****Suppression****************************/

create policy "products_delete_policy"
on products
for delete
to authenticated
using (
    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )
);

/*TRIGGER automatique pour updated_at*/
create or replace function update_updated_at_column()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

create trigger update_products_updated_at
before update on products
for each row
execute function update_updated_at_column();


create trigger update_stock_movements_updated_at
before update on stock_movements
for each row
execute function update_updated_at_column();

create trigger update_profiles_updated_at
before update on profiles
for each row
execute function update_updated_at_column();

create trigger update_shops_updated_at
before update on shops
for each row
execute function update_updated_at_column();

/**********TABLE MOUVEMENT de stock********************/
create table stock_movements (
    id uuid primary key default gen_random_uuid(),
    shop_id uuid not null references shops(id),
    product_id uuid not null reference products(id),
    product_name text not null,
    product_barcode text,
    type text not null,
    reason text not null,
    quantity integer not null,
    comment text,
    username text,
    role text,
    movement_date timestamptz,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);
alter table public.stock_movements
add column if not exists product_id uuid;

alter table stock_movements
add constraint fk_stock_movements_shop
foreign key (shop_id)
references shops(id)
on delete cascade;

alter table stock_movements
add constraint fk_stock_movements_products
foreign key (product_id)
references products(id)
on delete cascade;

/*********INDEX**********************/
create index idx_stock_movements_shop
on stock_movements(shop_id);

create index idx_stock_movements_product
on stock_movements(product_barcode);

create index idx_stock_movements_date
on stock_movements(created_at desc);

create index idx_stock_movements_updated_at
on products(updated_at);

alter table stock_movements
enable row level security;

/**********POLICY SELECT****************/
create policy "Users can read stock movements"
on stock_movements
for select
using (
    shop_id in (
        select shop_id
        from profiles
        where id = auth.uid()
    )
);
/**********POLICY INSERT****************/
create policy "Users can insert stock movements"
on stock_movements
for insert
with check (
    shop_id in (
        select shop_id
        from profiles
        where id = auth.uid()
    )
);

/**********POLICY DELETE****************/
create policy "stock_movements_delete_policy"
on stock_movements
for delete
to authenticated
using (
    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )
);

/**************Les ventes**************************/
-- Entête vente
create table sales (
    id uuid primary key default gen_random_uuid(),
    invoice_number text,
    shop_id uuid not null references shops(id),
    sale_number text,
    total_brut numeric(12,2) default 0,
    total_remise numeric(12,2) default 0,
    total_net numeric(12,2) default 0,
    total_items integer default 0,
    client_phone text,
    client_name text,
    payment_method text,
    user_name text,
    user_role text,
    items jsonb,
    payment jsonb
    status text default 'paid',
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);

alter table sales
add column items jsonb;

alter table sales
add column payment jsonb;

ALTER TABLE sales
ADD CONSTRAINT fk_sales_shop
FOREIGN KEY (shop_id)
REFERENCES shops(id)
ON DELETE CASCADE;

-- Détail vente
create table sale_items (
    id uuid primary key default gen_random_uuid(),
    sale_id uuid not null references sales(id) on delete cascade,
    product_id uuid references products(id),
    product_name text not null,
    barcode text,
    quantity integer not null,
    unit_price numeric(12,2) not null,
    detail_price numeric(12,2) default 0,
    wholesale_price numeric(12,2) default 0,
    is_wholesale boolean default false,
    discount numeric(12,2) default 0,
    line_total numeric(12,2) default 0,
    shop_id uuid references shops(id),
    created_at timestamptz default now()
);
--Fonction alimentation sale_items
create or replace function populate_sale_items()
returns trigger
language plpgsql
as $$
declare
    item jsonb;
begin
    delete from sale_items
    where sale_id = new.id;
    for item in
        select *
        from jsonb_array_elements(new.items)
    loop
        insert into sale_items (
            sale_id,
            product_id,
            product_name,
            quantity,
            unit_price,
            detail_price,
            wholesale_price,
            is_wholesale,
            discount,
            line_total,
            shop_id
        )
        values (
            new.id,
           (item->>'productId')::uuid,
            item->>'name',
            coalesce((item->>'quantity')::int,0),
            coalesce(
                (item->>'price')::numeric, 0),
            coalesce((item->>'detailPrice')::numeric,0),

            coalesce((item->>'wholesalePrice')::numeric,0),

            coalesce((item->>'isWholesale')::boolean,false),

            coalesce((item->>'remise')::numeric,0),

            coalesce((item->>'total')::numeric,0),
            new.shop_id
        );

    end loop;
    return new;
end;
$$;

---------TRIGGER Sale_items------------
create trigger trg_populate_sale_items
after insert on sales
for each row
execute function populate_sale_items();

ALTER TABLE sale_items
ADD COLUMN shop_id UUID;
--sales
ALTER TABLE sale_items
ADD CONSTRAINT fk_sale_items_sale
FOREIGN KEY (sale_id)
REFERENCES sales(id)
ON DELETE CASCADE;
--products
ALTER TABLE sale_items
ADD CONSTRAINT fk_sale_items_product
FOREIGN KEY (product_id)
REFERENCES products(id)
ON DELETE RESTRICT;
--Shop
ALTER TABLE sale_items
ADD CONSTRAINT fk_sale_items_shop
FOREIGN KEY (shop_id)
REFERENCES shops(id)
ON DELETE CASCADE;

--customer_credits
ALTER TABLE customer_credits
ADD CONSTRAINT fk_customer_credits_sale
FOREIGN KEY (sale_id)
REFERENCES sales(id)
ON DELETE CASCADE;


--les indexes

create index idx_sales_shop
on sales(shop_id);

create index idx_sales_date
on sales(created_at);

create index idx_sale_items_sale
on sale_items(sale_id);

create index idx_sale_items_product
on sale_items(product_id);

CREATE INDEX idx_sale_items_shop_id
ON sale_items(shop_id);


--Trigger
create trigger trg_sales_updated_at
before update on sales
for each row
execute function update_updated_at_column();

--Activer RLS
alter table sales
enable row level security;

alter table sale_items
enable row level security;

*******Policy SELECT**********
create policy "sales_select_by_shop"
on sales
for select
using (

    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )

);
**********Policy INSERT**********
create policy "sales_insert_by_shop"
on sales
for insert
with check (

    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )

);
**********Policy UPDATE**********
create policy "sales_update_by_shop"
on sales
for update
using (

    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )
)
with check (

    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )

);
***********Policy DELETE*********
create policy "sales_delete_by_shop"
on sales
for delete
using (

    shop_id = (
        select shop_id
        from profiles
        where id = auth.uid()
    )

);
**********Policy sale_items SELECT************
create policy "sale_items_select_by_shop"
on sale_items
for select
using (
    exists (
        select 1
        from sales s
        where s.id = sale_items.sale_id
        and s.shop_id = (
            select shop_id
            from profiles
            where id = auth.uid()
        )

    )

);
************Policy INSERT****************
create policy "sale_items_insert_by_shop"
on sale_items
for insert
with check (

    exists (

        select 1
        from sales s
        where s.id = sale_items.sale_id
        and s.shop_id = (
            select shop_id
            from profiles
            where id = auth.uid()
        )

    )

);
*******Policy UPDATE**********
create policy "sale_items_update_by_shop"
on sale_items
for update
using (

    exists (

        select 1
        from sales s
        where s.id = sale_items.sale_id
        and s.shop_id = (
            select shop_id
            from profiles
            where id = auth.uid()
        )

    )

);

*********Policy DELETE*************
create policy "sale_items_delete_by_shop"
on sale_items
for delete
using (
    exists (
        select 1
        from sales s
        where s.id = sale_items.sale_id
        and s.shop_id = (
            select shop_id
            from profiles
            where id = auth.uid()
        )
    )
);

***********Policy Image*****************
CREATE POLICY "Authenticated can upload images"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'product-images'
);

CREATE POLICY "Authenticated can view images"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'product-images'
);

CREATE POLICY "Public read product images"
ON storage.objects
FOR SELECT
TO public
USING (
  bucket_id = 'product-images'
);

***********Function stat***************
create or replace function get_shop_stats()
returns table (
    shop_id uuid,
    products_count bigint,
    sales_count bigint,
    movements_count bigint,
    sales_return_count bigint,
    last_sync timestamptz
)
language sql
security definer
as $$
    select
        s.id,

        (
            select count(*)
            from products p
            where p.shop_id = s.id
        ) as products_count,

        (
            select count(*)
            from sales sa
            where sa.shop_id = s.id
        ) as sales_count,

        (
            select count(*)
            from stock_movements sm
            where sm.shop_id = s.id
        ) as movements_count,

        (
            select count(*)
            from sale_returns sr
            where sr.shop_id = s.id
        ) as sales_return_count,

        greatest(

            coalesce(
                (
                    select max(updated_at)
                    from products p
                    where p.shop_id = s.id
                ),
                '1970-01-01'::timestamptz
            ),

            coalesce(
                (
                    select max(updated_at)
                    from stock_movements sm
                    where sm.shop_id = s.id
                ),
                '1970-01-01'::timestamptz
            ),

            coalesce(
                (
                    select max(updated_at)
                    from sale_returns sr
                    where sr.shop_id = s.id
                ),
                '1970-01-01'::timestamptz
            )

        ) as last_sync

    from shops s;
$$;

***********Policy Profiles**********

/*create policy profiles_update_policy
on public.profiles
for update
to authenticated
using (
    EXISTS (
        SELECT 1
        FROM profiles p
        WHERE p.id = auth.uid()
        AND p.role = 'super_admin'
    )
)
with check (
    EXISTS (
        SELECT 1
        FROM profiles p
        WHERE p.id = auth.uid()
        AND p.role = 'super_admin'
    )
);

create policy profiles_update_own_shop
on public.profiles
for update
to authenticated
using (
    auth.uid() = id
)
with check (
    auth.uid() = id
);*/
drop policy if exists profiles_update_policy
on public.profiles;

create policy profiles_update_policy
on public.profiles
for update
to authenticated
using (
    public.is_super_admin()
    OR
    (
        public.my_role() = 'admin'
        AND shop_id = public.my_shop_id()
    )

)
with check (

    public.is_super_admin()
    OR

    (
        public.my_role() = 'admin'
        AND shop_id = public.my_shop_id()
    )

);
drop policy if exists profiles_delete_policy
on public.profiles;

create policy profiles_delete_policy
on public.profiles
for delete
to authenticated
using (

    public.is_super_admin()

    OR

    (
        public.my_role() = 'admin'
        AND shop_id = public.my_shop_id()
    )

);


--1-Fonction pour recuperer mon shop_id
create or replace function public.my_shop_id()
returns uuid
language sql
security definer
set search_path = public
as $$
   select shop_id from public.profiles
where id = auth.uid()
$$;

--2-Fonction pour checker super_admin
create or replace function public.is_super_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles 
    where id = auth.uid() and role = 'super_admin'
  )
$$;


*************Policy shops***************
drop policy if exists "shops_update_policy" on public.shops
create policy shops_update_policy
on public.shops
for update
to authenticated
using (
    id = public.my_shop_id()
    OR
    public.is_super_admin()
)
with check (
   id = public.my_shop_id()
    OR
    public.is_super_admin()
);

drop policy if exists "shops_delete_policy"
on public.shops;

create policy "shops_delete_policy"
on public.shops
for delete
to authenticated
using (

    exists (
        select 1
        from profiles p
        where p.id = auth.uid()
        and p.role = 'super_admin'
    )

);

create policy profiles_select_policy
on public.profiles
for select
to authenticated
using (
    public.is_super_admin()
    OR
    (
        public.my_role() = 'admin'
        AND shop_id = public.my_shop_id()
    )
    OR
    id = auth.uid()
);

create policy shops_insert_policy
on public.shops
for insert
to authenticated
with check (
    auth.uid() is not null
);

alter table public.profiles
add constraint profiles_role_check
check (
    role in (
        'super_admin',
        'admin',
        'vendeur'
    )
);

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS active_session_id UUID;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS session_last_activity TIMESTAMPTZ;

alter table public.shops
add column created_by uuid;

***********Table sale_returns*******************
create table if not exists public.sale_returns (
    id uuid primary key default gen_random_uuid(),
    shop_id uuid not null,
    product_id uuid not null,
    product_name text not null,
    sale_id uuid,
    invoice_number text,
    quantity integer not null default 1,
    unit_price numeric(12,2) not null default 0,
    total_amount numeric(12,2) not null default 0,
    return_type text not null,
    reason text,
    created_by text,
    created_at timestamptz default now(),
    updated_at timestamptz default now()

);
alter table public.sale_returns
add column if not exists sale_id uuid;

alter table public.sale_returns
add column if not exists invoice_number text;

alter table public.sale_returns
add column if not exists product_id uuid;

alter table public.sale_returns
add constraint sale_returns_type_check
check (
    return_type in (
        'refund',
        'exchange',
        'credit_note'
    )
);
****************RLS*************************
alter table public.sale_returns
enable row level security;

create policy sale_returns_select_policy
on public.sale_returns
for select
to authenticated
using (
    shop_id = public.my_shop_id()
    OR
    public.is_super_admin()
);

create policy sale_returns_insert_policy
on public.sale_returns
for insert
to authenticated
with check (
    shop_id = public.my_shop_id()
    OR
    public.is_super_admin()
);

alter table public.sale_returns
add constraint fk_sale_returns_shop
foreign key (shop_id)
references public.shops(id)
on delete cascade;

alter table public.sale_returns
add constraint fk_sale_returns_product
foreign key (product_id)
references public.products(id)
on delete cascade;

************Table cash_movements***************
create table cash_movements (
    id uuid primary key default gen_random_uuid(),
    shop_id uuid not null,
    type text not null,
    category text not null,
    amount numeric not null default 0,
    payment_method text,
    invoice_number text,
    reference text,
    comment text,
    created_by text,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
);
alter table cash_movements
add column invoice_number text;
****************RLS cash_movements*************************
alter table public.cash_movements
enable row level security;

create policy cash_movements_select_policy
on public.cash_movements
for select
to authenticated
using (
    shop_id = public.my_shop_id()
    OR
    public.is_super_admin()
);

create policy cash_movements_insert_policy
on public.cash_movements
for insert
to authenticated
with check (
    shop_id = public.my_shop_id()
    OR
    public.is_super_admin()
);

************Function start_user_session************************
CREATE OR REPLACE FUNCTION public.start_user_session()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    new_session_id UUID;
    current_session_id UUID;
    last_activity TIMESTAMPTZ;
BEGIN

    -- Vérifier l'authentification Supabase
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Utilisateur non authentifié';
    END IF;

    -- Verrouiller le profil pendant la vérification
    SELECT
        active_session_id,
        session_last_activity
    INTO
        current_session_id,
        last_activity
    FROM public.profiles
    WHERE id = auth.uid()
      AND active = true
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profil introuvable ou désactivé';
    END IF;

    -- Refuser une deuxième connexion si la session
    -- précédente est encore valide
    IF current_session_id IS NOT NULL
       AND (
           last_activity IS NULL
           OR last_activity > NOW() - INTERVAL '1 hour'
       )
    THEN
        RAISE EXCEPTION 'SESSION_ALREADY_ACTIVE';
    END IF;

    -- Créer une nouvelle session
    new_session_id := gen_random_uuid();

    UPDATE public.profiles
    SET
        active_session_id = new_session_id,
        session_last_activity = NOW()
    WHERE id = auth.uid();

    RETURN new_session_id;

END;
$$;

***************end_user_session*****************
CREATE OR REPLACE FUNCTION public.end_user_session(
    p_session_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN

    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Utilisateur non authentifié';
    END IF;

    UPDATE public.profiles
    SET
        active_session_id = NULL,
        session_last_activity = NULL
    WHERE id = auth.uid()
      AND active_session_id = p_session_id;

    RETURN FOUND;

END;
$$;

REVOKE ALL ON FUNCTION public.end_user_session(UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.end_user_session(UUID)
TO authenticated;

**************Update_session_activity**************
CREATE OR REPLACE FUNCTION public.update_session_activity(
    p_session_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_last_activity TIMESTAMPTZ;
BEGIN

    -- Vérifier l'authentification
    IF auth.uid() IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Récupérer la dernière activité
    -- et verrouiller la ligne
    SELECT session_last_activity
    INTO v_last_activity
    FROM public.profiles
    WHERE id = auth.uid()
      AND active = true
      AND active_session_id = p_session_id
    FOR UPDATE;

    -- Session inexistante ou remplacée
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    -- Session expirée après 1 heure
    IF v_last_activity IS NULL
       OR v_last_activity <= NOW() - INTERVAL '1 hour'
    THEN
        RETURN FALSE;
    END IF;

    -- Actualiser l'activité
    UPDATE public.profiles
    SET session_last_activity = NOW()
    WHERE id = auth.uid()
      AND active_session_id = p_session_id;

    RETURN TRUE;

END;
$$;

-- Interdire l'exécution publique
REVOKE ALL ON FUNCTION public.update_session_activity(UUID)
FROM PUBLIC, anon;

-- Autoriser les utilisateurs authentifiés
GRANT EXECUTE ON FUNCTION public.update_session_activity(UUID)
TO authenticated;