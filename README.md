# 🧾 POS Gestion Stock & Vente

Application web offline-first pour gérer :

- ventes
- stock produits
- crédits clients

## 💱 Devise de paiement

Au moment de la vente, le vendeur peut choisir GNF, EUR ou USD. Un administrateur configure les taux de conversion dans **Paramètres** (valeur d'1 EUR ou USD en GNF). Le dernier utilisateur ayant enregistré les taux est affiché dans `shops.currency_rates_updated_by_username` ; son identifiant Supabase reste aussi conservé dans `shops.currency_rates_updated_by`. Les montants comptables restent en GNF et les paiements conservent aussi la devise, le montant reçu et le taux appliqué. Chaque versement ultérieur d'un crédit et chaque mouvement manuel de caisse peuvent utiliser une devise différente ; la caisse conserve l'équivalent GNF ainsi que le montant et le taux d'origine.

Avant d'utiliser cette option, appliquer les migrations `supabase/migrations/20270101_shop_currency_rates.sql`, `supabase/migrations/20270101223500_shop_currency_rate_audit.sql`, `supabase/migrations/20270101224000_shop_currency_rate_username.sql` et `supabase/migrations/20270102111300_cash_movement_currency.sql` dans le projet Supabase.

---

## 🚀 Stack technique

- Vanilla JS
- localStorage (offline)
- Service Worker
- Vercel

---

## 📁 Structure