/************************************************************** 
 FUNCTION : Init Data chargement des données depuis supabase
***************************************************************/

async function initializeLocalData() {
    try {

        const shopId = await getCurrentShopId();

        if (!shopId) {
            console.error("Aucun magasin associé");
            return false;
        }

        //console.log("🔄 Initialisation des données...");

        // Produits
        const products = await getProductsSupabase(shopId);

        if (products?.length) {
            await db.products.bulkPut(products);
            //console.log(`✅ ${products.length} produits importés`);
        }

        // Mouvements de stock
        const stockMovements = await getStockMovementsSupabase(shopId);

        if (stockMovements?.length) {
            await db.stockMovements.bulkPut(stockMovements);
            //console.log(`✅ ${stockMovements.length} mouvements importés`);
        }

        // retours client
        const saleReturns = await getSaleReturnsSupabase(shopId);

        if (saleReturns?.length) {
            await db.saleReturns.bulkPut(saleReturns);
        }



        // Profils
        const profiles = await getProfilesSupabase(shopId);

        if (profiles?.length) {
            await db.profiles.bulkPut(profiles);
            //console.log(`✅ ${profiles.length} profils importés`);
        }
        // Ventes
        const sales = await getSalesSupabase(shopId);

        if (sales?.length) {

            await db.sales.bulkPut(sales.map(mapSale));

            //console.log(`✅ ${sales.length} ventes importées`);

        }

        // Mouvement de caisse

        const cashMovements =
            await getCashMovementsSupabase(shopId);

        if (cashMovements?.length) {

            await db.cashMovements.bulkPut(cashMovements);

            //console.log(`✅ ${cashMovements.length} mouvements de caisse importés`);

        }

        // ==============================
        // INITIALISATION TERMINÉE
        // ==============================

        localStorage.setItem(
            "first_sync_done",
            "true"
        );

        //console.log("✅ Initialisation terminée");

        return true;

    } catch (error) {
        console.error(
            "Erreur initialisation",
            error
        );
        return false;
    }
}

/************************************************************** 
 FUNCTION : Init Data prémiere connexion
***************************************************************/
async function bootstrapData() {

    const productsCount = await db.products.count();
    const profilesCount = await db.profiles.count();
    const movementsCount = await db.stockMovements.count();
    const saleReturnCount = await db.saleReturns.count();
    const cashMovementsCount = await db.cashMovements.count();

    if (
        productsCount === 0 ||
        profilesCount === 0 ||
        movementsCount === 0 ||
        saleReturnCount === 0 ||
        cashMovementsCount === 0
    ) {
        await initializeLocalData();
    }
}