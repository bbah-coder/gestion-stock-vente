/************************************************************
 * 📊 STOCK / HISTORIQUE
 ************************************************************/
// Mouvements chargés au démarrage
let stockMovements = [];

let currentMovementProductIndex = null;

let saleReturns = [];

async function initStockMovements() {

  try {

    const lastSync = await getSetting("stock_movements_last_sync");

    const movementsCount = await db.stockMovements.count();

    if (!lastSync || movementsCount === 0) {

      //console.log("📥 Import initial des mouvements...");

      await importStockMovementsToIndexedDB();

    }

    stockMovements = await loadStockMovements();

    syncStockMovements()
      .catch(error => {

        console.warn("⚠️ Synchronisation mouvements impossible", error);

      });

    //console.log(`✅ ${stockMovements.length} mouvements initialisés`);

  } catch (error) {

    console.error("❌ Erreur initStockMovements", error);

    stockMovements = [];

  }

}

/************************************************************
 * FUNCTION : Init saleRetours
 ************************************************************/
async function initSaleReturns() {

  try {

    const lastSync = await getSetting("sale_returns_last_sync");

    const returnsCount = await db.saleReturns.count();

    if (
      !lastSync ||
      returnsCount === 0
    ) {

      //console.log(
      // "📥 Import initial des retours..."
      // );

      await importSaleReturnsToIndexedDB();

    }

    saleReturns =
      await loadSaleReturns();

    syncSaleReturns()
      .catch(error => {

        console.warn(
          "⚠️ Synchronisation retours impossible",
          error
        );

      });

    //console.log(
    //   `✅ ${saleReturns.length} retours initialisés`
    // );

  } catch (error) {

    console.error(
      "❌ Erreur initSaleReturns",
      error
    );

    saleReturns = [];

  }

}


/************************************************************
 * FUNCTION : ajout stock
 ************************************************************/
function addStock(index) {

  const p = products[index];

  const qty = prompt(`Ajouter du stock pour : ${p.name}`);

  // ✅ 1. Annuler ou vide → on quitte sans message
  if (qty === null || qty.trim() === "") {
    return;
  }

  const value = parseInt(qty);

  if (isNaN(value) || value <= 0) {
    showToast("Quantité invalide");
    return;
  }

  // ✅ mise à jour stock
  p.stock += value;

  // ✅ mise à jour stock initial (important)
  if (p.initialStock === undefined) {
    p.initialStock = p.stock;
  }

  p.initialStock += value;

  stockLogs.unshift({
    product: p.name,
    type: "AJOUT",
    quantity: value,
    date: new Date().toLocaleString()
  });

  localStorage.setItem("stockLogs", JSON.stringify(stockLogs));

  // ✅ sauvegarde
  localStorage.setItem("products", JSON.stringify(products));
  localStorage.setItem("products_updated_at", Date.now() + "_" + Math.random());

  render();

  showToast(
    `✅ Stock mis à jour\n\nProduit : ${p.name}\nAjout : +${value}\nNouveau stock : ${p.stock}`
  );

}

/************************************************************
 * FUNCTION : Historique des mouvements
 ************************************************************/
function renderStockHistory() {

  const container = document.getElementById("stockHistory");

  const filter = document.getElementById("filterType").value;
  const search = document.getElementById("searchHistory").value.toLowerCase();

  container.innerHTML = "";

  let filteredLogs = stockLogs;

  // ✅ filtre type
  if (filter !== "ALL") {
    filteredLogs = filteredLogs.filter(log => log.type === filter);
  }

  // ✅ filtre produit
  filteredLogs = filteredLogs.filter(log =>
    log.product.toLowerCase().includes(search)
  );

  // ✅ TRI DATE
  filteredLogs.sort((a, b) => new Date(b.date) - new Date(a.date));

  // ✅ PAGINATION CALCUL
  const totalPages = Math.ceil(filteredLogs.length / itemsPerPageHistoryStock) || 1;

  if (currentPageHistoryStock > totalPages) {
    currentPageHistoryStock = 1;
  }

  const start = (currentPageHistoryStock - 1) * itemsPerPageHistoryStock;
  const paginated = filteredLogs.slice(start, start + itemsPerPageHistoryStock);

  // ✅ aucun résultat
  if (paginated.length === 0) {
    container.innerHTML = "<tr><td colspan='4'>Aucun résultat</td></tr>";
    renderPaginationHistoryStock(filteredLogs.length);
    return;
  }

  // ✅ affichage
  paginated.forEach(log => {

    const row = document.createElement("tr");

    row.innerHTML = `
      <td>${log.product}</td>
      <td>${log.type}</td>
      <td>
        ${log.type === "VENTE" ? "-" : "+"}${Math.abs(log.quantity)}
      </td>
      <td>${log.date}</td>
    `;

    row.style.color = log.type === "VENTE" ? "red" : "green";

    container.appendChild(row);
  });

  // ✅ pagination UI
  renderPaginationHistoryStock(filteredLogs.length);
}

/************************************************************
 * FUNCTION : Pagination historique mouvement de stock
 ************************************************************/
function renderPaginationHistoryStock(totalItems) {

  const container = document.getElementById("paginationHistoryStock");

  if (!container) return;

  container.innerHTML = "";

  const totalPages = Math.ceil(totalItems / itemsPerPageHistoryStock) || 1;

  // ⬅️
  const prev = document.createElement("button");
  prev.innerText = "⬅️";
  prev.disabled = currentPageHistoryStock === 1;

  prev.onclick = () => {
    currentPageHistoryStock--;
    renderStockHistory();
  };

  container.appendChild(prev);

  for (let i = 1; i <= totalPages; i++) {

    const btn = document.createElement("button");
    btn.innerText = i;

    if (i === currentPageHistoryStock) {
      btn.style.background = "#2ecc71";
    }

    btn.onclick = () => {
      currentPageHistoryStock = i;
      renderStockHistory();
    };

    container.appendChild(btn);
  }

  // ➡️
  const next = document.createElement("button");
  next.innerText = "➡️";
  next.disabled = currentPageHistoryStock === totalPages;

  next.onclick = () => {
    currentPageHistoryStock++;
    renderStockHistory();
  };

  container.appendChild(next);
}

function clearHistory() {

  const confirmClear = confirm("⚠️ Supprimer tout l'historique ?");

  if (!confirmClear) return;

  stockLogs = [];

  localStorage.setItem("stockLogs", JSON.stringify(stockLogs));

  renderStockHistory();

  showToast("✅ Historique vidé");
}

/************************************************************
 * FUNCTION : Gestion des mouvement de stock (nouvelle version)
 ************************************************************/
async function getSalesForProduct(productId) {

  const sales = await loadSales();

  const salesById = new Map(
    (sales || []).map(sale => [sale.id, sale])
  );

  let matchingSaleIds = new Set();

  (sales || []).forEach(sale => {

    const containsProduct = (sale.items || []).some(item =>
      (item.productId || item.product_id) === productId
    );

    if (containsProduct) {
      matchingSaleIds.add(sale.id);
    }

  });

  try {

    const saleItems = await db.saleItems
      .where("product_id")
      .equals(productId)
      .toArray();

    saleItems.forEach(saleItem => {

      if (salesById.has(saleItem.sale_id)) {
        matchingSaleIds.add(saleItem.sale_id);
      }

    });

  } catch (error) {
    console.warn("Impossible de lire les lignes de vente", error);
  }

  return [...matchingSaleIds]
    .map(saleId => salesById.get(saleId))
    .filter(Boolean)
    .sort((a, b) =>
      new Date(b.date || b.created_at || 0) -
      new Date(a.date || a.created_at || 0)
    );

}

async function openStockMovement(index) {

  currentMovementProductIndex = index;

  const returnAmountInput = document.getElementById("returnAmount");
  returnAmountInput.readOnly = true;

  document.getElementById("movementQuantity").oninput = () => {
    const quantity =
      Number(
        document.getElementById(
          "movementQuantity"
        ).value || 0
      );

    const product = products[currentMovementProductIndex];

    if (!product) return;

    let unitPrice = Number(product.price || 0);

    // ✅ Prix gros
    if (
      product.wholesalePrice &&
      product.wholesaleMinQty &&
      quantity >= product.wholesaleMinQty
    ) {

      unitPrice = Number(product.wholesalePrice);

    }

    document.getElementById(
      "returnAmount"
    ).value =
      quantity * unitPrice;
  };

  document.getElementById(
    "movementType"
  ).value = "entry";

  document.getElementById(
    "movementReason"
  ).value = "achat";

  document.getElementById(
    "movementQuantity"
  ).value = "";

  document.getElementById(
    "movementComment"
  ).value = "";

  document.getElementById("returnAmount").value = "";

  document.getElementById("returnType").value = "refund";

  // Masquer les champs retour au départ
  document.getElementById(
    "returnFields"
  ).style.display = "none";

  document.getElementById(
    "stockMovementModal"
  ).style.display = "flex";

}

async function prepareReturnFields() {

  const product =
    products[currentMovementProductIndex];

  if (!product) {
    return;
  }

  const returns =
    await db.saleReturns.toArray() || [];

  const returnedQuantity = returns
    .filter(
      returnRecord =>
        returnRecord.product_id === product.id
    )
    .reduce(
      (sum, returnRecord) =>
        sum + Number(returnRecord.quantity || 0),
      0
    );

  const availableToReturn = Math.max(
    0,
    Number(product.sold || 0) - returnedQuantity
  );

  if (availableToReturn <= 0) {

    document.getElementById("movementReason").value = "achat";

    document.getElementById("returnFields").style.display =
      "none";

    showToast("Aucun retour possible pour ce produit");
    return;

  }

  document.getElementById("movementQuantity").max =
    String(availableToReturn);

  const invoiceInput =
    document.getElementById("returnInvoiceNumber");
  const saleIdInput =
    document.getElementById("returnSaleId");

  invoiceInput.value = "Recherche de la facture...";
  saleIdInput.value = "";

  const matchingSales =
    await getSalesForProduct(product.id);
  const suggestions =
    document.getElementById("returnInvoiceSuggestions");

  suggestions.innerHTML = "";

  matchingSales.forEach(sale => {

    if (!sale.invoiceNumber) {
      return;
    }

    const option = document.createElement("option");
    option.value = sale.invoiceNumber;
    suggestions.appendChild(option);

  });

  const detectedSale = matchingSales[0] || null;

  invoiceInput.value =
    detectedSale?.invoiceNumber || "";

  saleIdInput.value =
    detectedSale?.id || "";

  invoiceInput.oninput = () => {

    const enteredInvoice =
      invoiceInput.value.trim();
    const selectedSale = matchingSales.find(
      sale =>
        sale.invoiceNumber === enteredInvoice
    );

    saleIdInput.value =
      selectedSale?.id || "";

  };

}


/************************************************************
 * FUNCTION : Fermer le modal mouvements de stock
 ************************************************************/
function closeStockMovement() {

  document.getElementById("stockMovementModal").style.display = "none";

  currentMovementProductIndex = null;

}

// ADAPTER LES MOTIFS SELON LE TYPE 
document.getElementById("movementType").addEventListener("change", updateReasons);

/************************************************************
* FUNCTION : Gestion des motifs du mouvement de stock
************************************************************/
function updateReasons() {

  const type = document.getElementById("movementType").value;

  const reasonSelect = document.getElementById("movementReason");

  if (type === "entry") {

    reasonSelect.innerHTML = `
      <option value="achat">
        Achat fournisseur
      </option>

      <option value="retour">
        Retour client
      </option>
    `;

  } else {

    reasonSelect.innerHTML = `
      <option value="broken">
        Cassé
      </option>

      <option value="expired">
        Périmé
      </option>

      <option value="lost">
        Perdu
      </option>

      <option value="stolen">
        Vol
      </option>

      <option value="don">
        Don
      </option>
    `;
  }

}

/************************************************************
 * FUNCTION : Enregistre le mouvement
 ************************************************************/
async function saveStockMovement() {

  const quantity = parseInt(document.getElementById("movementQuantity").value);

  if (isNaN(quantity) || quantity <= 0) {

    showToast("Quantité invalide");

    return;
  }

  const type = document.getElementById("movementType").value;

  const reason = document.getElementById("movementReason").value;

  const comment = document.getElementById("movementComment").value.trim();

  // NOUVEAU
  const returnType = document.getElementById("returnType")?.value || null;

  const returnAmount = Number(document.getElementById("returnAmount")?.value || 0);


  // ✅ Validation retour client AVANT mouvement
  if (type === "entry" && reason === "retour") {

    const product = products[currentMovementProductIndex];

    const saleReturns = await db.saleReturns.toArray() || [];

    const sold = Number(product.sold || 0);

    const returned =
      saleReturns
        .filter(
          r => r.product_id === product.id
        )
        .reduce(
          (sum, r) =>
            sum + Number(r.quantity || 0),
          0
        );

    const availableToReturn = Math.max(0, sold - returned);

    // ✅ Aucun retour possible
    if (availableToReturn <= 0) {

      showToast("Aucun retour possible pour ce produit");
      return;
    }

    // ✅ Quantité supérieure au disponible
    if (quantity > availableToReturn) {

      showToast(`Retour impossible. Maximum autorisé : ${availableToReturn}`);

      return;
    }

    const profile = await getCurrentProfile();

    const currentShop = await getCurrentShop();
    const invoiceNumber =
      document
        .getElementById("returnInvoiceNumber")
        ?.value.trim() || "";

    if (!invoiceNumber) {

      showToast("Veuillez sélectionner ou saisir une facture");
      return;

    }

    const saleReturn = {
      id: crypto.randomUUID(),
      shop_id: currentShop.id,
      product_id: product.id,
      product_name: product.name,
      sale_id:
        document.getElementById("returnSaleId")?.value || null,
      invoice_number: invoiceNumber,
      quantity,
      unit_price:
        quantity > 0
          ? returnAmount / quantity
          : 0,
      total_amount: returnAmount,
      return_type: returnType,
      reason: comment,
      created_by:
        profile?.username ||
        "Système",
      created_at:
        new Date().toISOString(),
      updated_at:
        new Date().toISOString()

    };

    // Alimentation indexedDB
    await db.saleReturns.put(saleReturn);

    //Alimentation supabase
    const savedReturn = await saveSaleReturnSupabase(saleReturn);

    if (savedReturn) {

      await db.saleReturns.put({
        ...savedReturn,
        pending_sync: false
      });

    } else {

      await db.saleReturns.update(
        saleReturn.id,
        {
          pending_sync: true
        }
      );

    }

  }

  applyStockMovement(
    currentMovementProductIndex,
    type,
    quantity,
    reason,
    comment
  );

  closeStockMovement();

}

/************************************************************
 * FUNCTION : PERMET D'APPLIQUER LE MOUVEMENT
 ************************************************************/
async function applyStockMovement(index, type, quantity, reason, comment = "") {

  const p = products[index];

  p.entries ??= 0;
  p.broken ??= 0;
  p.expired ??= 0;
  p.lost ??= 0;
  p.stolen ??= 0;
  p.don ??= 0;

  // ✅ Entrées
  if (type === "entry") {
    p.stock += quantity;
    p.entries += quantity;
  }

  // ✅ Sorties
  else {
    if (p.stock < quantity) {
      showToast("Stock insuffisant");
      return;
    }

    p.stock -= quantity;

    console.log("TYPE =", type);
    console.log("REASON =", reason);

    switch (reason) {
      case "broken":
        p.broken += quantity;
        break;

      case "expired":
        p.expired += quantity;
        break;

      case "lost":
        p.lost += quantity;
        break;

      case "stolen":
        p.stolen += quantity;
        break;

      case "don":
        p.don += quantity;
        break;
    }

  }

  // Historique des mouvements de stock
  const profile = await getCurrentProfile();

  const shopId = await getCurrentShopId();

  const movements = {
    id: crypto.randomUUID(),
    shop_id: shopId,
    product_id: p.id,
    product: p.name,
    barcode: p.barcode,
    type,
    reason,
    quantity,
    comment,
    user:
      profile?.username ||
      localStorage.getItem("username") ||
      "Inconnu",
    role:
      profile?.role ||
      localStorage.getItem("userRole") ||
      "Inconnu",
    movement_date:
      new Date().toISOString(),
    date:
      new Date().toLocaleString("fr-FR"),
    //Gestion de sync offline vers supaBase
    pending_sync: false
  };
  stockMovements.unshift(movements);

  // ✅ Synchro Supabase
  let savedMovement = null;
  try {
    savedMovement = await saveStockMovementSupabase(movements);
  } catch (error) {

    console.warn("📴 Mouvement enregistré localement");
  }

  if (savedMovement) {
    await db.stockMovements.put(mapStockMovement(savedMovement));
  }
  else {
    await db.stockMovements.put({
      ...movements,
      pending_sync: true,
      created_at:
        new Date().toISOString(),
      updated_at:
        new Date().toISOString()
    });

  }

  // ✅ Mise à jour locale immédiate
  await db.products.put(p);

  // ✅ Tentative de synchronisation Supabase
  const updatedProduct = await updateProductSupabase(p);

  // ✅ Synchronisation réussie
  if (updatedProduct) {
    await db.products.put(mapProduct(updatedProduct));

    await db.products.update(p.id,
      {
        pending_sync: false
      }
    );

  }
  // ✅ Synchronisation échouée
  else {

    await db.products.update(p.id,
      {
        pending_sync: true
      }
    );

    console.warn("📴 Produit enregistré localement - synchronisation en attente");

  }

  //--------------------------------------
  // ✅ RAFRAICHISSEMENT
  //--------------------------------------
  render();

  showToast("✅ Mouvement enregistré");
}


/************************************************************
 * FUNCTION : La vue des mouvements de stock
 ************************************************************/
async function showProductHistory(productName) {

  const historyList = document.getElementById("historyList");

  historyList.innerHTML = "";

  const product = products.find(p => p.name === productName);

  const initialStockMovement = stockMovements.find(
    m =>
      m.product_name === productName &&
      m.reason === "initial_stock"
  );

  const initialStock = initialStockMovement?.quantity || 0;

  const historySummary = document.getElementById("historySummary");

  historySummary.innerHTML = `
  <div class="history-summary">

    <div>
      <strong>📦 Produit :</strong>
      ${product?.name || ""}
    </div>

    <div>
      <strong>📦 Stock réel :</strong>
      ${product?.stock || 0}
    </div>

    <div>
      <strong>📦 Stock initial :</strong>
      ${initialStock || 0}
    </div>

    <div>
      <strong>🛒 Ventes :</strong>
      ${product?.sold || 0}
    </div>

  </div>
`;

  let movements = stockMovements.filter(
    m =>
      m.product_name?.trim().toLowerCase() ===
      productName?.trim().toLowerCase()
  );

  const lastMovement = stockMovements
    .filter(
      m =>
        (m.product_name || "")
          .toLowerCase()
          .includes(productName.toLowerCase())
    )
    .sort(
      (a, b) =>
        new Date(b.movement_date) -
        new Date(a.movement_date)
    )[0];

  //console.log("Dernier mouvement :", lastMovement);


  // ✅ Ajouter les ventes
  //TOUTES LES VENTES DU PRODUIT
  const salesMovements =
    sales.filter(sale =>
      sale.items.some(
        item => item.name === product.name
      )
    );

  // TRIE DES DATES DES VENTES
  salesMovements.sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  );

  if (movements.length === 0) {

    historyList.innerHTML =
      "<p>Aucun mouvement</p>";

  } else {

    const grouped = {};

    movements.forEach(m => {

      if (!grouped[m.reason]) {
        grouped[m.reason] = [];
      }

      grouped[m.reason].push(m);

    });

    Object.entries(grouped)
      .forEach(([reason, items]) => {

        const totalQuantity =
          items.reduce(
            (sum, item) => sum + item.quantity,
            0
          );

        const div = document.createElement("div");

        div.className = "history-item";

        div.innerHTML = `
          <div class="history-title">

            ${getMovementIcon(reason)}

            ${formatReason(reason)}
                (${items.length})
          </div>

          <div class="history-total">

            <!--Mouvements : ${items.length} <br>-->
            Total : ${totalQuantity}

          </div>
        `;

        items.forEach(item => {

          div.innerHTML += `
            <div class="history-detail">
              
              <div>
                📦 Quantité :
                ${item.quantity}
              </div>

              <div>
                👤 ${item.user || item.username || "Inconnu"}
             </div>

            <div>
              ${formatRole(item.role)}
            </div>

              <div>
               📅 ${item.date ||
            new Date(
              item.movement_date || item.created_at
            ).toLocaleString("fr-FR")
            }
              </div>

              ${item.comment
              ? `
                  <div>
                    📝 ${item.comment}
                  </div>
                `
              : ""
            }

            </div>
          `;

        });

        historyList.appendChild(div);

      });

  }

  document.getElementById(
    "historyModal"
  ).style.display = "flex";

}

// FERMER LE MODAL HISTORIQUE DES MOUVEMENTS
function closeHistoryModal() {

  document.getElementById(
    "historyModal"
  ).style.display = "none";

}

//ICONES DES MOUVEMENTS
function getMovementIcon(reason) {

  switch (reason) {

    case "initial_stock":
      return "📦";

    case "sale":
      return "🛒";

    case "achat":
      return "📥";

    case "retour":
      return "↩️";

    case "broken":
      return "🔨";

    case "expired":
      return "⏰";

    case "lost":
      return "❓";

    case "stolen":
      return "🚨";

    case "don":
      return "🎁";

    default:
      return "📦";

  }

}

//LES LIBELLES DES MOUVEMENTS

function formatReason(reason) {

  const labels = {

    initial_stock: "Stock initial",

    sale: "Ventes",

    achat: "Achat fournisseur",

    retour: "Retour client",

    broken: "Cassé",

    expired: "Périmé",

    lost: "Perdu",

    stolen: "Vol",

    don: "Don"

  };

  return labels[reason] || reason;
}

/************************************************************
 * FUNCTION : Le label des rôles
 ************************************************************/
function formatRole(role) {

  const labels = {
    super_admin: "👑 Super Admin",
    admin: "🛠️ Admin",
    vendeur: "🛒 Vendeur"
  };

  return labels[role] || role;
}