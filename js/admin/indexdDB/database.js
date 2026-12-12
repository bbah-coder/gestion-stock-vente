const db = new Dexie("POS_DB");

db.version(4).stores({

    products: `
        id,
        shop_id,
        name,
        barcode,
        updated_at,
        category
    `,

    stockMovements: `
        id,
        shop_id,
        movement_date,
        updated_at,
        product_name,
        product_barcode
    `,

    profiles: `
        id,
        username,
        shop_id
    `,

    shops: `
        id,
        active
    `,

    sales: `
        id,
        shop_id,
        sync_action,
        created_at
    `,

    saleItems: `
        id,
        shop_id,
        sale_id,
        product_id
    `,

    saleReturns: `
        id,
        shop_id,
        product_id,
        return_type,
        created_at
    `,
    cashMovements: `
        id,
        shop_id,
        type,
        catagory,
        amount,
        created_at,
        pending_sync
    `,

    settings: `
        key
    `
});


async function getSetting(key) {

    const setting =
        await db.settings.get(key);

    return setting?.value || null;
}

async function setSetting(key, value) {

    await db.settings.put({
        key,
        value
    });

}

// database/import.js

async function importProductsToIndexedDB() {

    const products = await getProductsSupabase();

    await db.products.bulkPut(products);

    if (products.length > 0) {

        const newestUpdatedAt =
            products.reduce(
                (max, product) =>
                    product.updated_at > max
                        ? product.updated_at
                        : max,
                products[0].updated_at
            );

        await setSetting("products_last_sync", newestUpdatedAt);

        //console.log("✅ Mouvement sauvegardé dans IndexedDB");
    }
}

//Sync produit
async function syncProducts() {
    try {

        //Synchro vers supabase des produits en offline
        await uploadPendingProducts();

        const lastSync = await getSetting("products_last_sync");

        if (!lastSync) {
            //console.warn("Aucune date de synchro");
            return;
        }

        const { data, error } =
            await supabaseClient
                .from("products")
                .select("*")
                .gt(
                    "updated_at",
                    lastSync
                );

        if (error) {

            console.error(error);

            return;
        }

        const products =
            (data || []).map(mapProduct);

        if (products.length > 0) {

            await db.products.bulkPut(products);

            const newestUpdatedAt =
                products.reduce(
                    (max, product) =>
                        product.updated_at > max
                            ? product.updated_at
                            : max,
                    lastSync
                );

            await setSetting(
                "products_last_sync", newestUpdatedAt);

        }
        //console.log(`✅ ${products.length} produits synchronisés`);

    } catch (error) {

        console.warn("⚠️ Synchronisation impossible", error);

    }

}


async function loadProductsIndexedDB() {

    try {

        const products =
            await db.products
                .orderBy("name")
                .toArray();

        //console.log(`✅ ${products.length} produits chargés depuis IndexedDB`);

        return products;

    } catch (error) {

        console.error(
            "Erreur chargement IndexedDB",
            error
        );

        return [];
    }
}

//Les mouvement des stocks

async function importStockMovementsToIndexedDB() {

    const movements =
        await getStockMovementsSupabase();

    await db.stockMovements.bulkPut(
        movements
    );

    if (movements.length > 0) {

        const newestUpdatedAt =
            movements.reduce(
                (max, movement) =>
                    movement.updated_at > max
                        ? movement.updated_at
                        : max,
                movements[0].updated_at
            );

        await setSetting(
            "stock_movements_last_sync",
            newestUpdatedAt
        );
    }

    //console.log(`✅ ${movements.length} mouvements importés`);

}

async function syncStockMovements() {

    try {
        //Synchro supabase de mvt en offline
        await uploadPendingStockMovements();

        const lastSync = await getSetting("stock_movements_last_sync");

        if (!lastSync) {
            //console.warn("Aucune date de synchro mouvements");
            return;
        }
        const { data, error } =
            await supabaseClient
                .from("stock_movements")
                .select("*")
                .gt("updated_at", lastSync);

        if (error) {
            console.error(error);
            return;
        }
        const movements = (data || []).map(mapStockMovement);

        if (movements.length > 0) {

            await db.stockMovements.bulkPut(movements);

            const newestUpdatedAt =
                movements.reduce(
                    (max, movement) =>
                        movement.updated_at > max
                            ? movement.updated_at
                            : max,
                    lastSync
                );

            await setSetting("stock_movements_last_sync", newestUpdatedAt);
        }

        //console.log(`✅ ${movements.length} mouvements synchronisés`);

    } catch (error) {

        console.warn(
            "⚠️ Synchronisation mouvements impossible", error);
    }
    stockMovements = await loadStockMovements();

    products = await loadProducts();

    //render();

}

//Chrager le mvt en pending offline
async function uploadPendingStockMovements() {

    const pendingMovements = await getPendingStockMovements();

    //console.log(`${pendingMovements.length} mouvements à synchroniser`);

    const shopId = await getCurrentShopId();

    if (!shopId) {
        console.error("Aucun magasin associé");
        return;
    }

    for (const movement of pendingMovements) {

        try {

            const { error } =
                await supabaseClient
                    .from("stock_movements")
                    .insert([{
                        id: movement.id,
                        shop_id: shopId,
                        product_name: movement.product,
                        product_barcode:
                            movement.barcode ||
                            null,
                        type: movement.type,
                        reason: movement.reason,
                        quantity: movement.quantity,
                        comment:
                            movement.comment || "",
                        username:
                            movement.user,
                        role:
                            movement.role,
                        movement_date:
                            movement.movement_date
                    }]);

            if (error) {
                console.error("❌ Erreur synchro mouvement", movement.id, error);
                continue;
            }
            await db.stockMovements.update(movement.id,
                {
                    pending_sync: false
                }
            );

            //console.log("✅ Mouvement synchronisé", movement.id);

        } catch (error) {

            console.warn("📴 Synchronisation impossible", error);

        }

    }

}

//Recuperer les mvts à synchroniser vers supabase
async function getPendingStockMovements() {
    return await db.stockMovements
        .filter(
            movement =>
                movement.pending_sync === true
        )
        .toArray();
}

//Charger les produits à sync avec supabase
async function uploadPendingProducts() {

    const pendingProducts = await getPendingProducts();

    //console.log(`${pendingProducts.length} produits à synchroniser`);

    for (const product of pendingProducts) {

        const updatedProduct = await updateProductSupabase(product);

        if (!updatedProduct) {
            continue;
        }

        await db.products.update(
            product.id,
            {
                pending_sync: false
            }
        );

        //console.log("✅ Produit synchronisé", product.name);

    }

}


//Recuperer les produits mise à jour à synchro vers supabase
async function getPendingProducts() {

    return await db.products
        .filter(
            p => p.pending_sync === true
        )
        .toArray();

}

async function importProfilesToIndexedDB() {

    try {

        const currentShop =
            await loadCurrentShop();

        if (!currentShop) {
            return;
        }

        const { data, error } =
            await supabaseClient
                .from("profiles")
                .select("*")
                .eq(
                    "shop_id",
                    currentShop.id
                );

        if (error) {
            throw error;
        }

        const profiles =
            data || [];

        await db.profiles.bulkPut(
            profiles
        );

        if (profiles.length > 0) {

            const newestUpdatedAt =
                profiles.reduce(
                    (max, profile) =>
                        profile.updated_at > max
                            ? profile.updated_at
                            : max,
                    profiles[0].updated_at
                );

            await setSetting(
                "profiles_last_sync",
                newestUpdatedAt
            );

        }

        //console.log(`✅ ${profiles.length} profils importés`);

    } catch (error) {

        console.error(
            "Erreur import profils",
            error
        );

    }

}

async function syncProfiles() {

    try {

        const lastSync =
            await getSetting(
                "profiles_last_sync"
            );

        if (!lastSync) {

            //console.warn("Aucune date de synchro profils");

            return;

        }

        const currentShop =
            await loadCurrentShop();

        if (!currentShop) {
            return;
        }

        const { data, error } =
            await supabaseClient
                .from("profiles")
                .select("*")
                .eq(
                    "shop_id",
                    currentShop.id
                )
                .gt(
                    "updated_at",
                    lastSync
                );

        if (error) {

            console.error(error);

            return;

        }

        const profiles =
            data || [];

        if (profiles.length > 0) {

            await db.profiles.bulkPut(profiles);

            const newestUpdatedAt =
                profiles.reduce(
                    (max, profile) =>
                        profile.updated_at > max
                            ? profile.updated_at
                            : max,
                    lastSync
                );

            await setSetting(
                "profiles_last_sync", newestUpdatedAt);

        }

        //console.log(`✅ ${profiles.length} profils synchronisés`);

    } catch (error) {

        console.warn("⚠️ Synchronisation profils impossible", error);

    }

}

//Purge indexedDB mvt de stock

async function purgeOldStockMovements() {

    const limitDate = new Date();

    limitDate.setMonth(
        limitDate.getMonth() - 12
    );

    await db.stockMovements
        .filter(
            m =>
                new Date(
                    m.movement_date
                ) < limitDate
        )
        .delete();

}

//Purge indexedDB des ventes

async function purgeOldSales() {

    const limitDate = new Date();

    limitDate.setMonth(
        limitDate.getMonth() - 12
    );

    await db.sales
        .filter(
            s =>
                new Date(s.created_at) <
                limitDate
        )
        .delete();

}



async function importSalesToIndexedDB(sales) {

    try {

        if (!sales?.length) {

            //console.log("ℹ️ Aucune vente à importer");

            return true;

        }

        await db.sales.bulkPut(
            sales.map(mapSale)
        );

        //console.log(`✅ ${sales.length} ventes importées dans IndexedDB`);

        return true;

    } catch (error) {

        console.error(
            "❌ Erreur import ventes IndexedDB",
            error
        );

        return false;

    }

}

async function getSaleItemsSupabase(shopId) {

    try {

        const { data, error } =
            await supabaseClient
                .from("sale_items")
                .select("*")
                .eq("shop_id", shopId)
                .order("created_at", {
                    ascending: false
                });

        if (error) {

            console.error(
                "❌ Erreur chargement sale_items",
                error
            );

            return [];

        }

        //console.log(`✅ ${data.length} lignes de vente récupérées`);

        return data;

    } catch (error) {

        console.error(
            "❌ Erreur getSaleItemsSupabase",
            error
        );

        return [];

    }

}

async function importSaleItemsToIndexedDB() {

    try {

        const shopId =
            await getCurrentShopId();

        const saleItems =
            await getSaleItemsSupabase(shopId);

        if (!saleItems?.length) {

            //console.log("ℹ️ Aucune ligne de vente à importer");

            return true;

        }

        await db.saleItems.bulkPut(
            saleItems.map(mapSaleItem)
        );

        //console.log(`✅ ${saleItems.length} lignes de vente importées`);

        return true;

    } catch (error) {

        console.error(
            "❌ Erreur import saleItems",
            error
        );

        return false;

    }

}


// Récupérer les ventes à synchroniser vers Supabase
async function getPendingSales() {

    return await db.sales
        .filter(
            sale =>
                sale.pending_sync === true
        )
        .toArray();

}

async function uploadPendingSales() {

    const pendingSales = await getPendingSales();

    //console.log(`${pendingSales.length} vente(s) à synchroniser`);

    for (const sale of pendingSales) {

        let syncedSale = null;

        if (
            sale.sync_action === "insert"
        ) {
            syncedSale =
                await saveSaleToSupabase(sale);

        } else if (
            sale.sync_action === "update"
        ) {
            syncedSale =
                await updateSaleSupabase(sale);
        }

        if (!syncedSale) {
            continue;
        }

        await db.sales.update(
            sale.id,
            {
                pending_sync: false,

                sync_action: null
            }
        );

        //console.log("✅ Vente synchronisée", sale.id);

    }

}

async function syncSales() {

    try {

        // ✅ Upload des ventes offline
        await uploadPendingSales();

        const lastSync = await getSetting("sales_last_sync");

        if (!lastSync) {

            //console.warn("Aucune date de synchro ventes");

            return;

        }

        const shopId = await getCurrentShopId();

        const { data, error } =
            await supabaseClient
                .from("sales")
                .select("*")
                .eq("shop_id", shopId)
                .gt("updated_at", lastSync);

        if (error) {

            console.error("❌ Erreur syncSales", error);

            return;

        }

        if (data?.length) {

            await db.sales.bulkPut(
                data.map(mapSale)
            );

            //console.log(`✅ ${data.length} ventes synchronisées`);

        }

        await saveSetting("sales_last_sync", new Date().toISOString());

    } catch (error) {

        console.error("❌ Erreur syncSales", error);

    }

}


async function importSaleReturnsToIndexedDB() {

    const saleReturns =
        await getSaleReturnsSupabase();

    await db.saleReturns.bulkPut(
        saleReturns
    );

    if (saleReturns.length > 0) {

        const newestUpdatedAt =
            saleReturns.reduce(
                (max, saleReturn) =>
                    saleReturn.updated_at > max
                        ? saleReturn.updated_at
                        : max,
                saleReturns[0].updated_at
            );

        await setSetting(
            "sale_returns_last_sync",
            newestUpdatedAt
        );

    }

}

async function syncSaleReturns() {

    try {

        // ✅ Synchronisation des retours créés hors ligne
        await uploadPendingSaleReturns();

        const lastSync =
            await getSetting(
                "sale_returns_last_sync"
            );

        if (!lastSync) {

            //console.warn(
            //    "Aucune date de synchro retours"
            // );

            return;
        }

        const { data, error } =
            await supabaseClient
                .from("sale_returns")
                .select("*")
                .gt(
                    "updated_at",
                    lastSync
                );

        if (error) {

            console.error(error);

            return;
        }

        const returns = data || [];

        if (returns.length > 0) {

            await db.saleReturns.bulkPut(
                returns
            );

            const newestUpdatedAt =
                returns.reduce(

                    (max, saleReturn) =>

                        saleReturn.updated_at > max
                            ? saleReturn.updated_at
                            : max,

                    lastSync
                );

            await setSetting(
                "sale_returns_last_sync",
                newestUpdatedAt
            );

        }

        //console.log(
        //    `✅ ${returns.length} retours synchronisés`
        // );

    } catch (error) {

        console.warn(
            "⚠️ Synchronisation retours impossible",
            error
        );

    }

    saleReturns =
        await loadSaleReturns();

    //render();

}

async function uploadPendingSaleReturns() {

    const pendingReturns =
        await getPendingSaleReturns();

    //console.log(
    //    `${pendingReturns.length} retours à synchroniser`
    // );

    const shopId =
        await getCurrentShopId();

    if (!shopId) {

        console.error(
            "Aucun magasin associé"
        );

        return;
    }

    for (const saleReturn of pendingReturns) {

        try {

            const { error } =
                await supabaseClient
                    .from("sale_returns")
                    .insert([{

                        id: saleReturn.id,

                        shop_id: shopId,

                        product_id:
                            saleReturn.product_id,

                        product_name:
                            saleReturn.product_name,

                        quantity:
                            saleReturn.quantity,

                        unit_price:
                            saleReturn.unit_price,

                        total_amount:
                            saleReturn.total_amount,

                        return_type:
                            saleReturn.return_type,

                        reason:
                            saleReturn.reason || "",

                        created_by:
                            saleReturn.created_by,

                        created_at:
                            saleReturn.created_at,

                        updated_at:
                            saleReturn.updated_at

                    }]);

            if (error) {

                console.error(
                    "❌ Erreur synchro retour",
                    saleReturn.id,
                    error
                );

                continue;
            }

            await db.saleReturns.update(
                saleReturn.id,
                {
                    pending_sync: false
                }
            );

            //console.log(
            //    "✅ Retour synchronisé",
            //    saleReturn.id
            // );

        } catch (error) {

            console.warn(
                "📴 Synchronisation retour impossible",
                error
            );

        }

    }

}

async function getPendingSaleReturns() {

    return await db.saleReturns
        .filter(
            r => r.pending_sync === true
        )
        .toArray();

}

//Sync pending mouvement caisse

async function syncCashMovements() {

    // ==============================
    // 1. MOUVEMENTS EN ATTENTE
    // ==============================

    const pendingMovements = await db.cashMovements
        .filter(m => m.pending_sync === true)
        .toArray();

    if (pendingMovements.length === 0) {
        return;
    }

    //console.log(`🔄 ${pendingMovements.length} mouvement(s) de caisse à synchroniser`);

    let successCount = 0;
    let errorCount = 0;

    // ==============================
    // 2. SYNCHRONISATION
    // ==============================

    for (const movement of pendingMovements) {

        try {

            const { pending_sync, sync_action, ...remoteMovement } =
                movement;

            const { data, error } = await supabaseClient
                .from("cash_movements")
                .upsert(remoteMovement, {
                    onConflict: "id"
                })
                .select()
                .single();

            if (error) {
                throw error;
            }

            // ==============================
            // 3. MISE À JOUR INDEXEDDB
            // ==============================

            await db.cashMovements.put({

                ...movement,
                ...data,

                pending_sync: false,
                sync_action: null

            });

            successCount++;

            //console.log("✅ Mouvement synchronisé :", movement.id);

        } catch (error) {

            errorCount++;

            console.error(
                "❌ Erreur synchronisation mouvement :",
                movement.id,
                error
            );

        }

    }

    console.log("📊 Synchronisation caisse :", {
        successCount,
        errorCount
    });

    if (errorCount > 0) {
        throw new Error(
            `${errorCount} mouvement(s) de caisse non synchronisé(s)`
        );
    }

}