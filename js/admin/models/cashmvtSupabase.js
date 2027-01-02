async function addCashMovement({

    type,
    category,
    amount,
    currency = "GNF",
    currencyAmount = amount,
    exchangeRate = 1,
    paymentMethod = "",
    invoiceNumber = "",
    reference = "",
    comment = ""

}) {

    // ==============================
    // VALIDATION
    // ==============================

    const validTypes = ["income", "expense"];

    if (!validTypes.includes(type)) {
        throw new Error("Type de mouvement invalide");
    }

    const montant = Number(amount);

    if (
        !Number.isFinite(montant) ||
        !Number.isSafeInteger(Math.round(montant * 100)) ||
        montant <= 0
    ) {
        throw new Error("Montant invalide");
    }

    const montantDevise = Number(currencyAmount);
    const taux = Number(exchangeRate);
    const devisesAutorisees = ["GNF", "EUR", "USD"];

    if (
        !devisesAutorisees.includes(currency) ||
        !Number.isFinite(montantDevise) ||
        montantDevise <= 0 ||
        !Number.isFinite(taux) ||
        taux <= 0
    ) {
        throw new Error("Devise ou taux de conversion invalide");
    }

    if (!category?.trim()) {
        throw new Error("Catégorie obligatoire");
    }

    // ==============================
    // MAGASIN ET UTILISATEUR
    // ==============================

    const shopId = await getCurrentShopId();

    if (!shopId) {
        throw new Error("Aucun magasin sélectionné");
    }

    const profile = await getCurrentProfile();

    const now = new Date().toISOString();

    // ==============================
    // CRÉATION DU MOUVEMENT
    // ==============================

    const movement = {

        id: crypto.randomUUID(),
        shop_id: shopId,
        type,
        category: category.trim(),
        amount: montant,
        currency,
        currency_amount: montantDevise,
        exchange_rate: taux,
        payment_method: paymentMethod,
        invoice_number: invoiceNumber || null,
        reference: reference || null,
        comment: comment || null,
        created_by: profile?.username || "Inconnu",
        created_at: now,
        updated_at: now,
        pending_sync: true,
        sync_action: "insert"

    };

    // ==============================
    // 1. SAUVEGARDE INDEXEDDB
    // ==============================

    await db.cashMovements.put(movement);

    //console.log("✅ Mouvement enregistré localement", movement);

    // ==============================
    // 2. SYNCHRONISATION SUPABASE
    // ==============================

    const savedMovement =
        await saveCashMovementSupabase(movement);

    if (savedMovement) {

        await db.cashMovements.put({

            ...movement,
            ...savedMovement,

            pending_sync: false,
            sync_action: null

        });

        //console.log("✅ Mouvement synchronisé Supabase");

    } else {

        console.warn(
            "📴 Mouvement conservé dans IndexedDB en attente de synchronisation"
        );

    }

    // ==============================
    // 3. ACTUALISATION CAISSE
    // ==============================

    await renderCashMovements();

    return movement;

}

// ---------------------------------------------
// ✅ Ajouter un mouvement cash dans Supabase
// ---------------------------------------------
async function saveCashMovementSupabase(movement) {

    try {

        const { data, error } =
            await supabaseClient
                .from("cash_movements")
                .insert([{
                    id: movement.id,
                    shop_id: movement.shop_id,
                    type: movement.type,
                    category: movement.category,
                    amount: movement.amount,
                    currency: movement.currency,
                    currency_amount: movement.currency_amount,
                    exchange_rate: movement.exchange_rate,
                    payment_method: movement.payment_method,
                    invoice_number: movement.invoice_number,
                    reference: movement.reference,
                    comment: movement.comment,
                    created_by: movement.created_by,
                    created_at: movement.created_at,
                    updated_at: movement.updated_at
                }])
                .select()
                .single();

        if (error) throw error;

        return data;

    } catch (error) {

        console.error(
            "Erreur saveCashMovementSupabase",
            error
        );

        return null;

    }

}

/**************************************************************
 FUNCTION : Récupération des mouvements de caisse Supabase
***************************************************************/

async function getCashMovementsSupabase(shopId) {

    const { data, error } = await supabaseClient
        .from("cash_movements")
        .select("*")
        .eq("shop_id", shopId)
        .order("created_at", {
            ascending: false
        });

    if (error) {

        console.error(
            "❌ Erreur récupération mouvements caisse",
            error
        );

        throw error;

    }

    return data || [];

}

/**************************************************************
 FUNCTION : Charger les mouvements de caisse
 Supabase -> IndexedDB
***************************************************************/

async function loadCashMovements() {

    try {

        const shopId = await getCurrentShopId();

        if (!shopId) {
            console.warn("Aucun magasin sélectionné");
            return [];
        }

        // 1. Récupérer les mouvements Supabase
        const remoteMovements =
            await getCashMovementsSupabase(shopId);

        // 2. Préserver les mouvements locaux non synchronisés
        const localMovements =
            await db.cashMovements
                .where("shop_id")
                .equals(shopId)
                .toArray();

        const pendingIds = new Set(
            localMovements
                .filter(m => m.pending_sync === true)
                .map(m => m.id)
        );

        // 3. Préparer les mouvements à importer
        const movementsToImport =
            remoteMovements
                .filter(m => !pendingIds.has(m.id))
                .map(m => ({
                    ...m,
                    pending_sync: false
                }));

        // 4. Enregistrer dans IndexedDB
        if (movementsToImport.length) {

            await db.cashMovements.bulkPut(
                movementsToImport
            );

        }

        // 5. Retourner les mouvements locaux actualisés
        const movements =
            await db.cashMovements
                .where("shop_id")
                .equals(shopId)
                .toArray();

        //console.log(`✅ ${movements.length} mouvements de caisse disponibles`);

        return movements;

    } catch (error) {

        console.error(
            "❌ Erreur chargement mouvements caisse",
            error
        );

        return [];

    }

}
