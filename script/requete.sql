ETtWEHP6PBxSmst3en5P2L/O0Ws6eFG8UGQ934dTrUo=


$aes = [System.Security.Cryptography.Aes]::Create()
try {
    $aes.KeySize = 256
    $aes.GenerateKey()
    [Convert]::ToBase64String($aes.Key)
}
finally {
    $aes.Dispose()
}


select
    name,
    category,
    stock,
    shop_id
from products;

alter table products
add column sold integer default 0;

alter table products
add column entries integer default 0;

alter table products
add column broken integer default 0;

alter table products
add column expired integer default 0;

alter table products
add column lost integer default 0;

alter table products
add column stolen integer default 0;

alter table products
add column don integer default 0;

ALTER TABLE profiles
ADD CONSTRAINT profiles_username_unique
UNIQUE (username);


select
    policyname,
    cmd,
    qual,
    with_check
from pg_policies
where schemaname = 'public'
and tablename = 'profiles';