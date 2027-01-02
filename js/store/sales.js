/************************************************************
 * 📦 MODULE : VENTES / PANIER / HISTORIQUE
 * ==========================================================
 * 🎯 RESPONSABILITÉS :
 * - Gestion du panier (ajout / suppression / modification)
 * - Validation des ventes
 * - Dashboard des ventes du jour
 * - Historique des ventes (jour + détail)
 * - Pagination des données
 *
 * 🔹 Panier & ventes :
 * - vendre(index)              → ajouter produit au panier
 * - renderCart()               → afficher le panier
 * - updateQty(i, val)          → modifier quantité
 * - removeItem(i)              → supprimer produit
 * - validerPanier()            → valider une vente
 *
 * 🔹 Dashboard :
 * - renderDashboard()          → ventes du jour
 * - updateCartBadge()          → badge panier
 *
 * 🔹 Historique :
 * - renderSalesByDay()         → liste CA par jour
 * - showDetail(date)           → afficher détail d’un jour
 * - filterSalesByDate()        → KPI + analyse jour
 * - onChangeHistoryDate()      → changement date
 * - updateHistoryInput()       → type filtre (day/month/year)
 *
 * 🔹 Pagination :
 * - renderPaginationToday()    → pagination ventes jour
 * - renderPaginationDetail()   → pagination détail
 * - renderPaginationHistory()  → pagination historique
 * - changePageHistory()        → navigation pages
 *
 * 🔹 Maintenance :
 * - fixSales()                 → recalcul CA historique
 *
 ************************************************************/

let stockMovements = [];

let saleValidationInProgress = false;

let currentCreditIndex = null;
let currentRemainingAmount = 0;

function getCheckoutCurrency() {
  return getPaymentCurrency();
}

function onPaymentCurrencyChange() {
  const currency = getCheckoutCurrency();
  const rate = getCurrencyRate(currency);
  const select = document.getElementById("paymentCurrency");
  const hint = document.getElementById("paymentCurrencyHint");

  if (!rate) {
    if (select) select.value = "GNF";
    showToast("Configurez le taux de cette devise dans les paramètres.", "warning");
    return;
  }

  localStorage.setItem("paymentCurrency", currency);
  const paidCurrencyLabel = document.getElementById("paidNowCurrencyLabel");
  if (paidCurrencyLabel) paidCurrencyLabel.textContent = getCurrencySymbol(currency);
  if (hint) {
    hint.textContent = currency === "GNF"
      ? "Les prix et le paiement restent en GNF."
      : `Taux appliqué : 1 ${currency} = ${formatGnfCurrency(rate)}.`;
  }

  if (typeof renderCart === "function" && cart.length) renderCart();
}

function onCreditPaymentCurrencyChange() {
  const select = document.getElementById("creditPaymentCurrency");
  if (!select) return;

  const currency = select.value || "GNF";
  const rate = getCurrencyRate(currency);
  const amountLabel = document.getElementById("creditPaymentAmountCurrency");
  const hint = document.getElementById("creditPaymentRateHint");

  if (!rate) {
    select.value = "GNF";
    showToast("Configurez le taux de cette devise dans les paramètres.", "warning");
    return;
  }

  localStorage.setItem("creditPaymentCurrency", currency);
  if (amountLabel) amountLabel.textContent = getCurrencySymbol(currency);
  if (hint) {
    hint.textContent = currency === "GNF"
      ? "Le montant sera enregistré en GNF."
      : `Taux appliqué : 1 ${currency} = ${formatGnfCurrency(rate)}.`;
  }

  const amountInput = document.getElementById("creditPaymentAmount");
  if (amountInput && currentRemainingAmount > 0) {
    amountInput.step = currency === "GNF" ? "1" : "0.01";
    amountInput.max = String(convertGnfToCurrency(currentRemainingAmount, currency));
  }
  if (currentCreditIndex !== null) {
    const remainingLabel = document.getElementById("creditRemainingLabel");
    if (remainingLabel) {
      remainingLabel.textContent =
        `💰 Montant restant : ${formatPaymentSummary(currentRemainingAmount, currency)}`;
    }
  }
}

const today = new Date().toISOString().split("T")[0];
document.getElementById("filterDate").value = today;

//EVENT FILTRE CREDIT
document.getElementById("searchCredit").addEventListener("input", () => {
  visibleCreditCount = creditPerPage;
  renderCreditDashboard();
});

const inputCredit = document.getElementById("searchCredit");
const clearBtnCredit = document.getElementById("clearSearchCredit");

// Afficher / cacher la croix
inputCredit.addEventListener("input", () => {
  clearBtnCredit.style.display = inputCredit.value ? "block" : "none";
});

// Action clic croix
clearBtnCredit.addEventListener("click", () => {
  inputCredit.value = "";
  clearBtnCredit.style.display = "none";
  visibleCreditCount = creditPerPage;
  renderCreditDashboard(); // recharge ta liste
});


//INIT vente

async function initSales() {

  try {

    const lastSync = await getSetting("sales_last_sync");

    const salesCount = await db.sales.count();

    if (
      !lastSync ||
      salesCount === 0
    ) {

      //console.log("🛒 Import initial des ventes...");

      const shopId = await getCurrentShopId();

      sales = await getSalesSupabase(shopId);

      await importSalesToIndexedDB(sales);

    }

    sales = await loadSales();

    syncSales()
      .catch(error => {

        console.warn("⚠️ Synchronisation ventes impossible", error);

      });

    //console.log(`✅ ${sales.length} ventes initialisées`);

  } catch (error) {

    console.error("❌ Erreur initSales", error);

  }

}

/*GET PRODUCT PRICE*/
function getProductPrice(product, quantity) {

  const promo = Number(product.promo) || 0;

  // ✅ Prix détail avec promo
  const detailPrice = promo > 0
    ? Number(product.price) * (1 - promo / 100)
    : Number(product.price);

  // ✅ Prix gros sans promo
  const wholesalePrice =
    Number(product.wholesalePrice) || 0;

  const wholesaleMinQty =
    Number(product.wholesaleMinQty) || 0;

  if (
    wholesalePrice > 0 &&
    wholesaleMinQty > 0 &&
    quantity >= wholesaleMinQty
  ) {

    return {
      price: wholesalePrice,
      isWholesale: true
    };

  }

  return {
    price: detailPrice,
    isWholesale: false
  };

}

/************************************************************
 * 🛒 AJOUT PRODUIT AU PANIER
 * ----------------------------------------------------------
 * Ajoute un produit avec gestion :
 * - stock
 * - promo
 * - validation quantité
 ************************************************************/
/*Nouvelle version compatible Mobile*/
function vendreWithQty(index, btn) {

  // ✅ support desktop + mobile
  let input =
    document.getElementById(`qty-${index}`) ||
    document.getElementById(`qty-mobile-${index}`);

  if (!input) {
    console.warn("Input non trouvé", index);
    return;
  }

  let q = parseInt(input.value || input.innerText) || 1;

  const produit = products[index];

  if (produit.stock <= 0) {
    showToast("❌ Stock épuisé");
    return;
  }

  const pricing = getProductPrice(produit, q);

  const exist = cart.find(i => i.index === index);

  if (exist) {

    const qtyToAdd =
      window.matchMedia("(min-width: 712px)").matches
        ? 1
        : q;

    if (exist.quantity + qtyToAdd > produit.stock) {
      showToast(
        `❌ Stock insuffisant\nDisponible : ${produit.stock}`
      );

      return;
    }

    exist.quantity += qtyToAdd;

    const pricing =
      getProductPrice(
        produit,
        exist.quantity
      );

    exist.price = pricing.price;
    exist.isWholesale = pricing.isWholesale;

  } else {

    if (q > produit.stock) {
      showToast(`❌ Stock insuffisant\nDisponible : ${produit.stock}`);
      return;
    }

    cart.push({
      index,
      productId: produit.id,
      name: produit.name,
      //price: parseFloat(finalPrice),
      price: pricing.price,
      quantity: q,
      isWholesale: pricing.isWholesale
    });
  }

  // ✅ feedback visuel (sécurisé 🔥)
  if (btn && btn.style) {
    btn.innerText = "✅";
    btn.style.background = "#2ecc71";

    setTimeout(() => {
      btn.innerText = "Ajouter";
      btn.style.background = "";
    }, 800);
  }

  // ✅ reset quantité
  if (input.tagName === "INPUT") {
    input.value = 1;
  } else {
    input.innerText = 1;
  }

  localStorage.setItem("cart", JSON.stringify(cart));
  renderCart();
  updateCartBadge();
  updateFloatingCart(); // ✅ important pour mobile
}

//--------------------------------------
// ✅ RECHERCHE PRODUIT PAR QR
//-------------------------------------

function addProductByBarcode(code) {

  const index = products.findIndex(
    p => p.barcode === code
  );

  if (index === -1) {
    showToast("❌ Produit introuvable");
    return;
  }

  const produit = products[index];

  // ✅ Aucun stock disponible
  if ((produit.stock || 0) <= 0) {

    showToast(
      `❌ Plus de stock disponible\n\nProduit : ${produit.name}`
    );

    return;
  }

  const exist = cart.find(
    i => i.index === index
  );

  if (
    exist &&
    exist.quantity >= produit.stock
  ) {

    if (
      lastScanned !== `STOCK-${produit.barcode}`
    ) {

      lastScanned =
        `STOCK-${produit.barcode}`;

      showToast(
        `❌ Plus de stock disponible\n\nProduit : ${produit.name}\nStock disponible : ${produit.stock}`
      );

      return;
    }

    return;
  }

  if (exist) {
    exist.quantity++;

    const pricing =
      getProductPrice(
        produit,
        exist.quantity
      );

    exist.price = pricing.price;
    exist.isWholesale =
      pricing.isWholesale;

  } else {
    const pricing =
      getProductPrice(
        produit,
        1
      );

    cart.push({
      index,
      name: produit.name,
      quantity: 1,
      price: pricing.price,
      isWholesale:
        pricing.isWholesale
    });

  }

  localStorage.setItem(
    "cart",
    JSON.stringify(cart)
  );

  renderCart();
  updateCartBadge();
  updateFloatingCart();
  updateCartMobileBtn();
}

// OUVERTURE SCANNER

let qrScanner = null;

let lastScanned = "";
let lastScanTime = 0;

function openQrScanner() {

  document.getElementById(
    "qrScannerModal"
  ).style.display = "flex";

  qrScanner = new Html5Qrcode(
    "qr-reader"
  );

  qrScanner.start(
    { facingMode: "environment" },
    {
      fps: 10,
      qrbox: 250
    },

    (decodedText) => {
      // ✅ évite les doubles scans
      if (
        decodedText === lastScanned &&
        Date.now() - lastScanTime < 1000
      ) {
        return;
      }
      lastScanned = decodedText;
      lastScanTime = Date.now();

      console.log(
        "QR détecté :",
        decodedText
      );

      // ✅ ajout produit
      addProductByBarcode(
        decodedText.trim()
      );

      showToast(
        "✅ Produit ajouté"
      );
    },

    () => { }

  )
    .catch(err => {
      console.error(
        "Erreur caméra :",
        err
      );
      showToast(
        "❌ Impossible d'accéder à la caméra"
      );
    });

}


function closeQrScanner() {

  if (!qrScanner) {
    document.getElementById(
      "qrScannerModal"
    ).style.display = "none";
    return;
  }
  qrScanner.stop()
    .then(() => {
      qrScanner.clear();
      qrScanner = null;
      document.getElementById(
        "qrScannerModal"
      ).style.display = "none";

    })
    .catch(console.error);

}

//--------------------------------------
// ✅ AJOUT MANUEL SI SCAN PAS OK
//-------------------------------------
function searchBarcodeManual() {

  const code = document
    .getElementById("manualBarcode")
    .value
    .trim();

  if (!code) return;

  addProductByBarcode(code);

  document.getElementById(
    "manualBarcode"
  ).value = "";

}


function changeQty(index, delta) {

  let el = document.getElementById(`qty-mobile-${index}`);
  if (!el) {
    el = document.getElementById(`qty-${index}`);
  }
  if (!el) {
    console.warn("❌ qty introuvable:", index);
    return;
  }

  let value;

  if (el.tagName === "INPUT") {
    value = parseInt(el.value) || 0;
  } else {
    value = parseInt(el.innerText) || 0;
  }

  const produit = products[index];
  const max = produit?.stock || 0;

  //const isTablet = window.matchMedia("(min-width: 712px) and (max-width: 1280px)").matches;
  const isTablet = window.matchMedia("(min-width: 712px)").matches;

  // ✅ ✅ TABLETTE → PAS DE VALUE MANUEL
  if (!isTablet) {
    value += delta;

    if (value < 0)
      value = 0;
    if (value >= max && delta > 0) {
      value = max;
      showToast(
        `❌ Stock insuffisant\nDisponible : ${max}`
      );
    }
    /*if (value > max)
      value = max;*/

    if (el.tagName === "INPUT") {
      el.value = value;
    } else {
      el.innerText = value;
    }
  }
  // console.log("✅ qty updated:", index, value);

  if (isTablet) {

    if (delta > 0) {

      vendreWithQty(index, null);

    } else {

      let existing =
        cart.find(item => item.index === index);

      if (existing) {
        existing.quantity -= 1;

        if (existing.quantity <= 0) {

          cart = cart.filter(item => item.index !== index);
        }
      }
    }

    // ✅ ✅ 🔥 SYNCHRO UI AVEC CART

    const existing = cart.find(item => item.index === index);
    const realQty = existing ? existing.quantity : 0;

    if (el.tagName === "INPUT") {
      el.value = realQty;
    } else {
      el.innerText = realQty;
    }
  }

  // ✅ UI toujours
  updateAddToCartButton();
  updateCartMobileBtn();

}

/************************************************************
 * 🛒 AFFICHAGE PANIER
 * ----------------------------------------------------------
 * Affiche les lignes du panier avec :
 * - image produit
 * - quantité modifiable
 * - total ligne
 ************************************************************/
function renderCart() {

  const table = document.querySelector("#cartSection table");
  const mobileDiv = document.getElementById("cartMobileList");

  table.style.display = "none";
  mobileDiv.style.display = "block";

  renderCartMobile();
  return;

  const totalEl = document.getElementById("total");

  // ✅ sécurité globale
  if (cart.length === 0) {
    creditData = null; // 🔥 reset automatique

    // ✅ redirection automatique vers produits
    setTimeout(() => {
      showSection("products");
    }, 300);

  }

  if (getPaymentMethod() === "credit" && creditData) {

    // ✅ total NET recalculé (IMPORTANT)
    const totalNet = cart.reduce((sum, i) => {
      const brut = i.price * i.quantity;
      const remise = Math.min(i.remise || 0, brut);
      return sum + (brut - remise);
    }, 0);

    // ✅ payé
    const paid = (creditData.payments || [])
      .reduce((sum, p) => sum + p.amount, 0);

    // ✅ ✅ restant correct
    const remaining = Math.max(0, totalNet - paid);


    totalEl.innerHTML = `
    <div><strong>💰 Total :</strong> ${formatGnfCurrency(total)}</div>
    <div style="color:#2ecc71;"><strong>✅ Payé :</strong> ${formatGnfCurrency(paid)}</div>
    <div style="color:#e74c3c;"><strong>📋 Restant :</strong> ${formatGnfCurrency(remaining)}</div>
  `;

  } else {

    totalEl.innerHTML = `
    <div><strong>💰 Total :</strong> ${formatGnfCurrency(total)}</div>
  `;

  }

  mobileDiv.style.display = "none";
  table.style.display = "table";
}


function updateRemise(index, value) {

  let remise = parseFloat(value) || 0;

  const item = cart[index];
  const brut = item.price * item.quantity;

  if (remise > brut) remise = brut;
  if (remise < 0) remise = 0;

  cart[index].remise = remise;

  localStorage.setItem("cart", JSON.stringify(cart));

  renderCart(); // ✅ uniquement ici
}



/************************************************************
 * 🔄 MODIFIER QUANTITÉ PANIER
 ************************************************************/
function updateQty(i, val) {

  let newQty = parseInt(val) || 1;

  const product = products[cart[i].index];
  const max = product?.stock || 0;

  // ✅ minimum bloqué à 1
  if (newQty < 1) newQty = 1;

  // ✅ maximum stock
  if (newQty > max) newQty = max;

  cart[i].quantity = newQty;

  // ✅ Gestion automatique prix gros
  const pricing = getProductPrice(
    product,
    newQty
  );

  cart[i].price = pricing.price;

  cart[i].isWholesale = pricing.isWholesale;

  localStorage.setItem(
    "cart",
    JSON.stringify(cart)
  );

  renderCart();
  updateCartBadge();
  updateFloatingCart();
  updateCartMobileBtn();

}

/************************************************************
 * ❌ SUPPRIMER PRODUIT PANIER
 ************************************************************/
function removeItem(i) {
  cart.splice(i, 1);

  // ✅ reset crédit si panier vide
  if (cart.length === 0) {
    creditData = null;
  }

  localStorage.setItem("cart", JSON.stringify(cart));
  renderCart();
  updateCartBadge();
  updateFloatingCart();
  updateCartMobileBtn();
}

/************************************************************
 * ✅ VALIDATION PANIER / VENTE
 * ----------------------------------------------------------
 * - met à jour stock
 * - enregistre vente
 * - enregistre logs
 * - reset panier
 ************************************************************/
async function validerPanier() {

  let total = 0;
  let totalItems = 0;

  let totalBrut = 0;
  let totalRemise = 0;
  let totalNet = 0;

  let clientPhone = document.getElementById("ticketPhone")?.value.trim() || "";
  const clientName = document.getElementById("clientPaiement")?.value.trim() || "";

  // ✅ Normalisation WhatsApp Guinée
  clientPhone = clientPhone
    ? formatWhatsAppPhone(clientPhone)
    : "";

  //const paymentMethod = document.getElementById("paymentMethod").value;
  const paymentMethod = getPaymentMethod();
  const paymentCurrency = getCheckoutCurrency();
  const exchangeRate = getCurrencyRate(paymentCurrency);

  const validateBtn = document.getElementById("validateCartBtn");

  const invoiceNumber = generateInvoiceNumber();

  // ✅ Anti double-clic
  if (saleValidationInProgress) {
    return;
  }

  if (!exchangeRate) {
    showToast("Configurez le taux de cette devise dans les paramètres.", "error");
    return;
  }

  saleValidationInProgress = true;

  validateBtn.disabled = true;

  validateBtn.textContent =
    "⏳ Validation...";

  try {
    // ✅ sécurité panier vide
    if (cart.length === 0) {
      showToast("❌ Panier vide, impossible de valider la vente");
      return;
    }

    // ✅ 1. CALCUL + STOCK
    for (const item of cart) {

      const product = products[item.index];

      if (product.stock < item.quantity) {
        showToast(`❌ Stock insuffisant pour ${product.name}`);
        return;
      }

      product.stock -= item.quantity;

      //Enregistrement local
      await db.products.put(product);

      //console.log("Produit sauvegardé dans IndexedDB", product.name);

      if (product.sold === undefined) {
        product.sold = 0;
      }

      product.sold += item.quantity;

      //Enregistrement local
      await db.products.put(product);

      //Derniere vente
      product.lastSaleAt = new Date().toISOString();

      //Synchronisation supabase
      await updateProductSupabase(product);

      //Création de mvt de stock
      const profile = await getCurrentProfile();
      const saleMovement = {
        product_id: product.id,
        product: product.name,
        barcode: product.barcode,
        type: "exit",
        reason: "sale",
        quantity: item.quantity,
        comment: "",//`Vente #${saleNumber}`,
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
        pending_sync: false

      };
      stockMovements.unshift(saleMovement);

      let savedMovement = null;

      try {

        savedMovement = await saveStockMovementSupabase(saleMovement);

      } catch (error) {
        console.warn("📴 Vente enregistrée localement");

      }
      if (savedMovement) {

        await db.stockMovements.put(mapStockMovement(savedMovement));

      } else {
        await db.stockMovements.put({
          ...saleMovement,
          id: crypto.randomUUID(),
          pending_sync: true,
          created_at:
            new Date().toISOString(),
          updated_at:
            new Date().toISOString()
        });

      }

      // ✅ ✅ ✅ CALCUL ICI (UNE SEULE FOIS)

      const brut = item.price * item.quantity;
      const remise = Math.min(item.remise || 0, brut);
      const net = brut - remise;

      totalBrut += brut;
      totalRemise += remise;
      totalNet += net;

      totalItems += item.quantity;

      stockLogs.unshift({
        product: item.name,
        type: "VENTE",
        quantity: item.quantity,
        date: new Date().toLocaleString()
      });

      // ✅ Mise à jour locale immédiate
      await db.products.put(product);

      // ✅ Tentative de synchronisation Supabase
      const updatedProduct = await updateProductSupabase(product);

      // ✅ Synchronisation réussie
      if (updatedProduct) {
        await db.products.put(mapProduct(updatedProduct));

        await db.products.update(product.id,
          {
            pending_sync: false
          }
        );

      }
      // ✅ Synchronisation échouée
      else {

        await db.products.update(product.id,
          {
            pending_sync: true
          }
        );

        console.warn("📴 Produit enregistré localement - synchronisation en attente");

      }
    }

    // ✅ sécurité total
    if (totalNet === 0) {
      showToast("❌ Le montant de la vente est nul");
      return;
    }

    // ✅ ✅ ✅ GESTION MODE DE PAIEMENT (VERSION PRO)
    let paymentDetails = null;

    if (paymentMethod === "credit") {

      if (!creditData) {
        showToast("❌ Veuillez saisir les infos crédit");
        return;
      }

      // ✅ 🔥 MISE À NIVEAU (sécurité si ancien modèle)
      if (!creditData.payments) {

        creditData.payments = creditData.paidNow > 0 ? [{
          amount: creditData.paidNow,
          date: new Date().toISOString()
        }] : [];

        creditData.total = totalNet;

        const totalPaid = creditData.payments
          .reduce((sum, p) => sum + p.amount, 0);

        creditData.remaining = totalNet - totalPaid;

        creditData.status =
          creditData.remaining <= 0 ? "PAYÉ" : "EN ATTENTE";
      }

      paymentDetails = {
        ...creditData,
        currency: paymentCurrency,
        exchangeRate,
        currencyAmount: convertGnfToCurrency(totalNet, paymentCurrency),
        roundingAdjustmentGnf:
          (convertCurrencyToGnf(
            convertGnfToCurrency(totalNet, paymentCurrency),
            paymentCurrency
          ) || 0) - totalNet
      };
    }

    if (paymentMethod === "mobile") {
      paymentDetails = {
        type: "mobile",
        total: totalNet,
        currency: paymentCurrency,
        exchangeRate,
        currencyAmount: convertGnfToCurrency(totalNet, paymentCurrency),
        roundingAdjustmentGnf:
          (convertCurrencyToGnf(
            convertGnfToCurrency(totalNet, paymentCurrency),
            paymentCurrency
          ) || 0) - totalNet,
        status: "PAYÉ"
      };
    }

    if (paymentMethod === "cash") {
      paymentDetails = {
        type: "cash",
        total: totalNet,
        currency: paymentCurrency,
        exchangeRate,
        currencyAmount: convertGnfToCurrency(totalNet, paymentCurrency),
        roundingAdjustmentGnf:
          (convertCurrencyToGnf(
            convertGnfToCurrency(totalNet, paymentCurrency),
            paymentCurrency
          ) || 0) - totalNet,
        status: "PAYÉ"
      };
    }

    // ✅ sauvegarde logs
    //localStorage.setItem("stockLogs", JSON.stringify(stockLogs));

    // ✅ ✅ ✅ ENREGISTREMENT VENTE (PRO)
    const salePhone =
      paymentMethod === "credit"
        ? creditData?.clientPhone || ""
        : clientPhone;

    const saleClientName =
      paymentMethod === "credit"
        ? creditData?.clientName || ""
        : clientName;

    const saleItems =
      cart.map(item => ({
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        isWholesale: item.isWholesale || false,
        detailPrice:
          products[item.index]?.price || 0,
        wholesalePrice:
          products[item.index]?.wholesalePrice || 0,
        remise: item.remise || 0,
        total:
          (item.price * item.quantity)
          - (item.remise || 0)
      }));

    if (saleItems.length === 0) {

      showToast(
        "❌ Aucun article dans la vente"
      );

      return;
    }

    const sale = {
      id: crypto.randomUUID(),
      invoiceNumber,
      shop_id: await getCurrentShopId(),
      user:
        localStorage.getItem("username"),
      role:
        localStorage.getItem("userRole"),
      items: saleItems,
      /*items: cart.map(item => ({
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        isWholesale:
          item.isWholesale || false,
        detailPrice:
          products[item.index]?.price || 0,
        wholesalePrice:
          products[item.index]?.wholesalePrice || 0,
        remise:
          item.remise || 0,
        total:
          (item.price * item.quantity)
          - (item.remise || 0)
      })),*/

      totalBrut,
      totalRemise,
      total: totalNet,
      totalItems,
      clientName: saleClientName,
      clientPhone: salePhone,
      paymentMethod,
      payment: {

        ...paymentDetails,

        total: totalNet,

        remaining:
          totalNet -
          (paymentDetails.payments?.reduce(
            (s, p) => s + p.amount,
            0
          ) || 0)

      },
      status:
        paymentMethod === "credit"
          ? "pending"
          : "paid",
      //pending_sync: false,
      date: new Date().toISOString()

    };
    await db.sales.put(sale);

    sales.unshift(sale);

    const savedSale = await saveSaleToSupabase(sale);

    if (savedSale) {

      try {

        await db.sales.put(
          mapSale(savedSale)
        );

        //console.log("✅ Vente enregistrée dans IndexedDB");

      } catch (error) {

        console.error("❌ Erreur sauvegarde vente IndexedDB", error);
      }

    } else {

      try {

        await db.sales.update(
          sale.id,
          {
            pending_sync: true,
            sync_action: "insert"
          }
        );

        console.warn("📴 Vente en attente de synchronisation");

      } catch (error) {

        console.error("❌ Erreur mise à jour pending_sync", error);

      }

    }

    // ✅ reset panier
    cart = [];
    localStorage.setItem("cart", JSON.stringify([]));

    // ✅ reset crédit
    creditData = null;

    // ✅ refresh UI
    renderCart();
    await refreshShopProducts();
    renderDashboard();
    renderSalesByDay();
    updateCartBadge();
    renderStatsTables();
    filterSalesByDate();
    renderLowStock();
    updateCartMobileBtn();


    showToast("✅ Vente validée avec succès");

    document.querySelector('input[name="paymentMethod"][value="cash"]').checked = true;
    //document.getElementById("ticketPhone").value = "";
    //document.getElementById("clientPaiement").value = "";

  } finally {

    saleValidationInProgress = false;

    if (validateBtn) {

      validateBtn.disabled = false;

      validateBtn.textContent =
        "✅ Valider vente";

    }

  }

}


/************************************************************
 * 🔔 BADGE PANIER
 * ----------------------------------------------------------
 * Met à jour le nombre d’articles affiché
 ************************************************************/

function updateCartBadge() {

  const btn = document.getElementById("cartBtn");

  let totalItems = 0;

  cart.forEach(item => {
    totalItems += item.quantity;
  });

  // ✅ texte bouton
  btn.innerHTML = `
    Panier 🛒 
    <span class="cart-badge">${totalItems}</span>
   `;

  // ✅ actif si panier non vide
  if (totalItems > 0) {

    // ✅ couleur active
    btn.classList.add("cart-active");

    // ✅ animation pulse
    btn.classList.add("cart-pulse");

    setTimeout(() => {
      btn.classList.remove("cart-pulse");
    }, 400);

  } else {
    btn.classList.remove("cart-active");
  }
}

/************************************************************
 * 📊 DASHBOARD VENTES DU JOUR
 * ----------------------------------------------------------
 * - CA total
 * - nb articles
 * - top produits
 ************************************************************/

async function renderDashboard() {

  const salesList = document.getElementById("salesList");
  salesList.innerHTML = "";

  // ✅ KPI
  let caEncaisse = 0;
  let encours = 0;
  let caTotal = 0;
  let totalItems = 0;
  let totalRemise = 0;
  let caTotalbrut = 0;
  let caNet = 0;
  let totalTickets = 0;

  const today = new Date().toDateString();

  document.getElementById("todayDate").innerText = formatDateFR(new Date());
  //formatDate(new Date().toLocaleDateString());

  const summary = {};

  const saleReturns = await db.saleReturns.toArray() || [];

  const todayReturn =
    new Date()
      .toISOString()
      .slice(0, 10);

  const totalRefunds =
    (saleReturns || [])

      .filter(r => {

        if (r.return_type !== "refund")
          return false;

        return (
          r.created_at?.slice(0, 10) ===
          todayReturn
        );

      })

      .reduce(
        (sum, r) =>
          sum +
          Number(
            r.total_amount || 0
          ),
        0
      );

  // ✅ 1. LOOP VENTES
  sales.forEach(sale => {

    if (new Date(sale.date).toDateString() === today) {

      totalTickets++; // ✅ 1 ticket = 1 vente

      const saleTotal = sale.payment?.total || sale.total || 0;

      caTotal += saleTotal;

      // ✅ PAIEMENT
      let totalPaid = 0;

      if (sale.payment?.type === "credit") {

        const payments = sale.payment.payments || [];

        totalPaid = payments.reduce((sum, p) => sum + (p.amount || 0), 0);

        caEncaisse += totalPaid;

        // ✅ encours calcul propre
        const creditRemaining = Math.max(0, saleTotal - totalPaid);

        encours += creditRemaining;

      } else {

        totalPaid = saleTotal;
        caEncaisse += saleTotal;
      }

      //NOUVEAU CALCUL REMISE (AU NIVEAU VENTE)
      const totalRemiseSale = sale.totalRemise ?? sale.items.reduce((sum, item) => {
        const brut = item.price * item.quantity;
        const net = item.total || brut;
        return sum + (brut - net);
      }, 0);

      totalRemise += totalRemiseSale;
      //const CaNet = brut - totalRemise;


      // ✅ recherche
      const search = document.getElementById("searchInput").value.toLowerCase().trim();

      sale.items.forEach(item => {

        if (search && !item.name.toLowerCase().includes(search)) {
          return;
        }

        totalItems += item.quantity;

        if (!summary[item.name]) {
          summary[item.name] = {
            quantity: 0,
            total: 0,       // ✅ payé uniquement
            totalNet: 0,    // ✅ total réel
            price: item.price,
            rawTotal: 0,
            remise: 0
          };
        }

        // ✅ total brut produit

        const brut = item.price * item.quantity;
        caTotalbrut += brut;
        const net = item.total || (brut - (item.remise || 0));

        summary[item.name].quantity += item.quantity;
        summary[item.name].rawTotal += brut;
        summary[item.name].remise += item.remise || 0;

        // ✅ répartition encaissé proportionnelle
        //const ratio = saleTotal > 0 ? totalPaid / saleTotal : 0;

        //summary[item.name].total += net * ratio;
        //summary[item.name].total += net;
        // ✅ total réel produit
        summary[item.name].totalNet += net;

        // ✅ ratio paiement (simple et stable)
        const ratio = saleTotal > 0 ? totalPaid / saleTotal : 0;

        // ✅ payé uniquement
        summary[item.name].total += net * ratio;


      });

    }

  });

  encours = Math.max(0, caTotal - caEncaisse);
  const CaNet = caTotalbrut - totalRemise - totalRefunds;

  const totalEncaisseNet = caEncaisse - totalRefunds
  // ✅ KPI affichage
  const remiseEl = document.getElementById("totalRemise");

  const retourEl = document.getElementById("totalRefunds");

  document.getElementById("caEncaisse").innerText = formatPrice(totalEncaisseNet);
  document.getElementById("encours").innerText = formatPrice(encours);
  document.getElementById("caBrut").innerText = formatPrice(caTotalbrut);
  document.getElementById("caNet").innerText = formatPrice(CaNet);
  remiseEl.innerHTML = `<span style="color:red;">- ${formatPrice(totalRemise)}</span>`;
  retourEl.innerHTML = `<span style="color:red;">- ${formatPrice(totalRefunds)}</span>`;
  document.getElementById("todayTickets").innerText = totalTickets;
  document.getElementById("todayItems").innerText = totalItems;

  document.querySelector("#todaySection table").style.display = "none";

  const mobileList = document.getElementById("salesListMobile");
  if (mobileList) mobileList.style.display = "flex";

  renderSalesMobile();


}


/************************************************************
 * 📅 LISTE VENTES PAR JOUR
 * ----------------------------------------------------------
 * Regroupe les ventes par date
 ************************************************************/
async function renderSalesByDay() {

  const container = document.getElementById("salesByDay");
  container.innerHTML = "";

  const today = new Date().toISOString().split("T")[0];

  const summary = {};

  //const saleReturns = await db.saleReturns.toArray() || [];
  const saleReturns = await getSalesReturn();

  sales.forEach(sale => {

    const d = new Date(sale.date);
    const key = d.toISOString().split("T")[0];

    if (!summary[key]) {
      summary[key] = {
        brut: 0,
        remise: 0,
        retours: 0,
        net: 0,
        encaisseNet: 0,
        encaisse: 0,
        credit: 0
      };
    }

    const saleTotal = sale.payment?.total || sale.total || 0;

    // ✅ recalcul brut
    let brutSale = 0;

    sale.items.forEach(item => {
      brutSale += item.price * item.quantity;
    });

    const netSale = saleTotal;
    const remiseSale = brutSale - netSale;

    // ✅ cumul
    summary[key].brut += brutSale;
    summary[key].remise += remiseSale;
    summary[key].net += netSale;

    // ✅ crédit / encaissé
    if (sale.payment?.type === "credit") {
      const payments = sale.payment.payments || [];

      const totalPaid = payments.reduce((sum, p) => sum + (p.amount || 0), 0);

      summary[key].encaisse += totalPaid;
      summary[key].credit += (netSale - totalPaid);

    } else {
      summary[key].encaisse += netSale;
    }
  });

  //Integration retours
  (saleReturns || []).forEach(retour => {

    if (retour.return_type !== "refund")
      return;

    const key =
      new Date(retour.created_at)
        .toISOString()
        .split("T")[0];

    summary[key] ??= {
      brut: 0,
      remise: 0,
      retours: 0,
      net: 0,
      encaisse: 0,
      encaisseNet: 0,
      credit: 0
    };

    summary[key].retours +=
      Number(retour.total_amount || 0);

  });

  Object.values(summary)
    .forEach(day => {
      day.encaisseNet = Number(day.encaisse || 0) - Number(day.retours || 0);
    });

  let dates = Object.keys(summary);

  // ✅ forcer la date sélectionnée
  const selectedDate = document.getElementById("filterDate").value;

  if (selectedDate && !dates.includes(selectedDate)) {
    dates.unshift(selectedDate);

    // ✅ créer ligne vide
    summary[selectedDate] = {
      brut: 0,
      remise: 0,
      retours: 0,
      net: 0,
      encaisse: 0,
      encaisseNet: 0,
      credit: 0
    };
  }

  if (!dates.includes(today)) {
    dates.unshift(today);
  }

  const sortedDates = dates.sort((a, b) => {
    if (a === today) return -1;
    if (b === today) return 1;
    return b.localeCompare(a);
  });

  const start = (currentPageHistory - 1) * itemsPerPageHistory;
  const paginatedDates = sortedDates.slice(start, start + itemsPerPageHistory);

  // ✅ RESPONSIVE SWITCH
  const isMobileOrTablet = window.matchMedia("(max-width: 1024px)").matches;
  //const isMobile = window.innerWidth <= 768;


  const table = document.getElementById("salesByDay").closest("table");
  const mobile = document.getElementById("historyMobileList");

  if (isMobileOrTablet) {
    if (table)
      table.style.display = "none";
    if (mobile)
      mobile.style.display = "flex";

    // ✅ transformer les données pour mobile
    /*const mobileData = paginatedDates.map(date => ({
                date: formatDateFR(new Date(date)),
                caBrut: summary[date].brut,
                remise: summary[date].remise,
                caNet: summary[date].encaisse,
                credit: summary[date].credit
            }));*/
    const mobileData = paginatedDates.map(date => ({
      rawDate: date, // ✅ IMPORTANT
      date: formatDateFR(new Date(date)),
      caBrut: summary[date].brut,
      remise: summary[date].remise,
      retours: summary[date].retours,
      caNet: summary[date].encaisseNet,
      credit: summary[date].credit
    }));

    renderHistoryMobile(mobileData);

    // ✅ pagination (IDENTIQUE desktop)
    // renderPaginationHistory(sortedDates.length);


    return; // ✅ STOP ici → ne pas rendre le tableau
  } else {
    if (table)
      table.style.display = "table";
    if (mobile)
      mobile.style.display = "none";
  }

  paginatedDates.forEach(date => {

    const row = document.createElement("tr");

    //const displayDate = new Date(date).toLocaleDateString();
    const displayDate = formatDateFR(new Date(date));

    row.innerHTML = `
       <td><span class="price-cell">${displayDate}</span></td>
 
       <td>
         <strong class="price-cell">${formatGnfCurrency(summary[date].brut)}</strong>
       </td>
 
      <td style="${summary[date].remise > 0 ? 'color:red;' : 'color:#999;'}">
       ${summary[date].remise > 0
        ? `- ${formatGnfCurrency(summary[date].remise)}`
        : "-"
      }
     </td>

      <td style="${summary[date].retours > 0 ? 'color:red;' : 'color:#999;'}">
       ${summary[date].retours > 0
        ? `- ${formatGnfCurrency(summary[date].retours)}`
        : "-"
      }
     </td>
 
    <td>
     <strong class="price-cell">✅ ${formatGnfCurrency(summary[date].encaisseNet)} encaissé</strong>
 
     ${summary[date].credit > 0 ? `
       <div style="color:orange; font-size:12px;">
         🟠 ${formatGnfCurrency(summary[date].credit)} crédit
       </div>
     ` : ""}
   </td>
 
   <td>
   <button onclick="showDetail('${date}')">
       Voir détail
     </button>
   </td>
 `;

    // ✅ mise en évidence aujourd’hui
    if (date === today) {
      row.style.background = "#d4edda";
      row.style.fontWeight = "bold";
    }

    container.appendChild(row);
  });

  renderPaginationHistory(sortedDates.length);
}

/************************************************************
 * 🔍 DÉTAIL JOURNÉE
 * ----------------------------------------------------------
 * Affiche :
 * - KPI du jour
 * - top produits
 * - comparaison jour précédent
 ************************************************************/
function showDetail(date) {

  document.getElementById("filterDate").value = date;

  currentPageDetail = 1;

  filterSalesByDate();

  // ✅ afficher le bloc détail
  document.getElementById("detailSection").style.display = "block";

  document.getElementById("historyKPI").scrollIntoView({
    behavior: "smooth"
  });
}



/************************************************************
 * 📄 PAGINATION VENTES JOUR
 ************************************************************/
function renderPaginationToday(totalItems) {

  const container = document.getElementById("paginationToday");
  if (!container) return;

  container.innerHTML = "";

  const totalPages = Math.ceil(totalItems / itemsPerPageToday) || 1;

  // ⬅️
  const prev = document.createElement("button");
  prev.innerText = "⬅️";
  prev.disabled = currentPageToday === 1;
  prev.onclick = () => {
    currentPageToday--;
    renderDashboard();
    // ✅ SCROLL AUTOMATIQUE
    document.getElementById("salesList").parentElement.scrollIntoView({
      behavior: "smooth"
    });
  };
  container.appendChild(prev);

  for (let i = 1; i <= totalPages; i++) {
    const btn = document.createElement("button");
    btn.innerText = i;

    if (i === currentPageToday) {
      btn.style.background = "#2ecc71";
    }

    btn.onclick = () => {
      currentPageToday = i;
      renderDashboard();
      // ✅ SCROLL AUTOMATIQUE
      document.getElementById("salesList").parentElement.scrollIntoView({
        behavior: "smooth"
      });
    };

    container.appendChild(btn);
  }

  // ➡️
  const next = document.createElement("button");
  next.innerText = "➡️";
  next.disabled = currentPageToday === totalPages;
  next.onclick = () => {
    currentPageToday++;
    renderDashboard();
    // ✅ SCROLL AUTOMATIQUE
    document.getElementById("salesList").parentElement.scrollIntoView({
      behavior: "smooth"
    });
  };
  container.appendChild(next);
}


/************************************************************
 * 📄 PAGINATION DÉTAIL
 ************************************************************/
function renderPaginationDetail(totalItems) {

  const container = document.getElementById("paginationDetail");
  if (!container) return;

  container.innerHTML = "";

  const totalPages = Math.ceil(totalItems / itemsPerPageDetail) || 1;

  // ⬅️
  const prev = document.createElement("button");
  prev.innerText = "⬅️";
  prev.disabled = currentPageDetail === 1;
  prev.onclick = () => {
    currentPageDetail--;
    filterSalesByDate();
    // ✅ SCROLL AUTOMATIQUE
    document.getElementById("salesDetail").parentElement.scrollIntoView({
      behavior: "smooth"
    });
  };
  container.appendChild(prev);

  for (let i = 1; i <= totalPages; i++) {
    const btn = document.createElement("button");
    btn.innerText = i;

    if (i === currentPageDetail) {
      btn.style.background = "#2ecc71";
    }

    btn.onclick = () => {
      currentPageDetail = i;
      filterSalesByDate();

      // ✅ SCROLL AUTOMATIQUE
      document.getElementById("salesDetail").parentElement.scrollIntoView({
        behavior: "smooth"
      });
    };

    container.appendChild(btn);
  }

  // ➡️
  const next = document.createElement("button");
  next.innerText = "➡️";
  next.disabled = currentPageDetail === totalPages;
  next.onclick = () => {
    currentPageDetail++;
    filterSalesByDate();
    // ✅ SCROLL AUTOMATIQUE
    document.getElementById("salesDetail").parentElement.scrollIntoView({
      behavior: "smooth"
    });
  };
  container.appendChild(next);
}

/************************************************************
 * 📄 PAGINATION HISTORIQUE
 ************************************************************/
function renderPaginationHistory(totalItems) {

  const container = document.getElementById("paginationHistory");
  if (!container) return;

  container.innerHTML = "";

  const totalPages = Math.ceil(totalItems / itemsPerPageHistory) || 1;

  // ⬅️
  const prevBtn = document.createElement("button");
  prevBtn.innerText = "⬅️";
  prevBtn.disabled = currentPageHistory === 1;
  prevBtn.onclick = () => changePageHistory(currentPageHistory - 1);
  container.appendChild(prevBtn);

  for (let i = 1; i <= totalPages; i++) {
    const btn = document.createElement("button");
    btn.innerText = i;

    if (i === currentPageHistory) {
      btn.style.background = "#2ecc71";
    }

    btn.onclick = () => changePageHistory(i);
    container.appendChild(btn);
  }

  // ➡️
  const nextBtn = document.createElement("button");
  nextBtn.innerText = "➡️";
  nextBtn.disabled = currentPageHistory === totalPages;
  nextBtn.onclick = () => changePageHistory(currentPageHistory + 1);
  container.appendChild(nextBtn);
}

/************************************************************
 * 🔄 CHANGEMENT PAGE HISTORIQUE
 ************************************************************/

function changePageHistory(page) {
  window.fromPagination = true;
  currentPageHistory = page;
  renderSalesByDay();
  window.fromPagination = false;

}

/************************************************************
 * 📅 CHANGEMENT DATE HISTORIQUE
 ************************************************************/

function onChangeHistoryDate() {

  currentPageHistory = 1;

  // ✅ mettre à jour uniquement le tableau
  renderSalesByDay();

  // ✅ cacher le détail
  document.getElementById("detailSection").style.display = "none";
}

/************************************************************
 * 🛠️ CORRECTION HISTORIQUE CA
 * ----------------------------------------------------------
 * Recalcule le CA des ventes existantes
 ************************************************************/
function fixSales() {

  sales.forEach(sale => {
    sale.total = sale.items.reduce((sum, item) => {
      return sum + (item.price * item.quantity);
    }, 0);
  });

  localStorage.setItem("sales", JSON.stringify(sales));

  showToast("✅ CA corrigé !");
}

/************************************************************
 * 🔧 CONFIGURATION FILTRE HISTORIQUE
 * ----------------------------------------------------------
 * Change le type d’entrée :
 * - jour
 * - mois
 * - année
 ************************************************************/
function updateHistoryInput() {

  const mode = document.getElementById("historyMode").value;
  const input = document.getElementById("filterDate");

  if (mode === "day") {
    input.type = "date";
  }

  if (mode === "month") {
    input.type = "month";
  }

  if (mode === "year") {
    input.type = "number";
    input.placeholder = "Ex: 2026";
  }

  // reset
  input.value = "";
}

function onPaymentChange() {

  const mode = getPaymentMethod();

  // ✅ ❌ BLOQUER DIRECT SI PANIER VIDE
  if (mode === "credit" && cart.length === 0) {
    showToast("🛒 Ajoutez un produit avant d'utiliser le crédit");

    // ✅ revenir sur comptant
    document.querySelector('input[name="paymentMethod"][value="cash"]').checked = true;

    return;
  }

  // ✅ ouvrir modal seulement si OK
  if (mode === "credit") {
    openCreditModal();
  }

}


function openCreditModal() {


  // ✅ ✅ ✅ RESET TOTAL CRÉDIT
  creditData = null;
  document.getElementById("clientName").value = "";
  document.getElementById("clientPhone").value = "";
  document.getElementById("dueDate").value = "";


  const modal = document.getElementById("creditModal");

  // ✅ sécurité panier vide (double protection)
  if (cart.length === 0) {
    showToast("🛒 Le panier est vide");

    document.querySelector('input[name="paymentMethod"][value="cash"]').checked = true;
    return;
  }

  // ✅ affichage modal
  modal.style.display = "flex";

  // ✅ ✅ calcul TOTAL NET (avec remise)
  const total = cart.reduce((sum, i) => {

    const price = Number(i.price) || 0;
    const qty = Number(i.quantity) || 0;

    const brut = price * qty;
    const remise = Math.min(Number(i.remise) || 0, brut);

    return sum + (brut - remise);

  }, 0);

  const currency = getCheckoutCurrency();
  const rate = getCurrencyRate(currency);
  if (!rate) {
    showToast("Configurez le taux de cette devise dans les paramètres.", "error");
    modal.style.display = "none";
    return;
  }

  // ✅ inputs
  const paidInput = document.getElementById("paidNow");
  const remainingInput = document.getElementById("remaining");

  // ✅ reset valeurs
  paidInput.value = 0;
  paidInput.step = currency === "GNF" ? "1" : "0.01";
  paidInput.max = String(convertGnfToCurrency(total, currency));
  remainingInput.value = total;

  // ✅ ✅ ✅ EVENT ULTRA IMPORTANT (fix principal)
  paidInput.oninput = function () {

    let paidCurrency = Number(this.value) || 0;
    const maximumCurrencyAmount = convertGnfToCurrency(total, currency);

    // ✅ empêcher dépassement
    if (paidCurrency > maximumCurrencyAmount) {
      paidCurrency = maximumCurrencyAmount;
      this.value = maximumCurrencyAmount;
    }

    const paid = getAppliedGnfAmount(paidCurrency, currency, total);
    const remaining = Math.max(total - paid, 0);

    // ✅ update UI
    remainingInput.value = remaining;


    // ✅ ✅ ✅ UPDATE UI EN DIRECT

    // ✅ ✅ ✅ NOUVEL OBJET PROPRE (PAS DE MERGE)
    creditData = {
      type: "credit",
      total: total,
      payments: paid > 0 ? [{
        amount: paid,
        currency,
        currencyAmount: paidCurrency,
        exchangeRate: rate,
        roundingAdjustmentGnf:
          (convertCurrencyToGnf(paidCurrency, currency) || 0) - paid
      }] : [],
      remaining: remaining
    };


    renderCart(); // 🔥 MAJ visuelle instant

    // ✅ BONUS : couleur dynamique
    if (remaining === 0) {
      remainingInput.style.color = "#2ecc71"; // vert
    } else {
      remainingInput.style.color = "#e74c3c"; // rouge
    }
  };

  // ✅ BONUS UX : focus automatique
  setTimeout(() => {
    paidInput.focus();
  }, 100);
}

function closeCreditModal() {

  document.getElementById("creditModal").style.display = "none";

  // reset si annulation
  //reset vers comptant
  document.querySelector('input[name="paymentMethod"][value="cash"]').checked = true;


  // ✅ ✅ ✅ RESET CREDIT
  creditData = null;

  renderCart(); // 🔥 refresh UI

}

function confirmCredit() {

  const paidNow = Number(document.getElementById("paidNow").value) || 0;
  const currency = getCheckoutCurrency();
  const rate = getCurrencyRate(currency);

  // ✅ TOTAL AVEC REMISE (IMPORTANT)
  const total = cart.reduce((sum, i) => {
    const brut = i.price * i.quantity;
    const remise = Math.min(i.remise || 0, brut);
    return sum + (brut - remise);
  }, 0);

  const paidNowGnf = getAppliedGnfAmount(paidNow, currency, total);
  const maximumPaymentAmount = convertGnfToCurrency(total, currency);
  const dueDate = document.getElementById("dueDate").value;
  const clientName = document.getElementById("clientName").value.trim();
  const clientPhone = document.getElementById("clientPhone").value.trim();

  if (!clientName) {
    showToast("❌ Nom client obligatoire");
    return;
  }

  // ✅ ✅ ✅ SÉCURITÉ MONTANT
  if (!rate || paidNowGnf === null) {
    showToast("Configurez le taux de cette devise dans les paramètres.", "error");
    return;
  }
  if (paidNow > maximumPaymentAmount) {
    showToast("❌ Le montant payé dépasse le total");
    return;
  }

  const remaining = Math.max(total - paidNowGnf, 0);

  // ✅ ✅ ✅ DATA CREDIT PROPRE
  creditData = {
    type: "credit",
    total: total,

    payments: paidNow > 0 ? [{
      amount: paidNowGnf,
      currency,
      currencyAmount: paidNow,
      exchangeRate: rate,
      roundingAdjustmentGnf:
        (convertCurrencyToGnf(paidNow, currency) || 0) - paidNowGnf,
      date: new Date().toISOString()
    }] : [],

    remaining: remaining,

    clientName,
    clientPhone,
    dueDate,
    createdAt: new Date().toISOString(),

    status: remaining > 0 ? "EN ATTENTE" : "PAYÉ"
  };

  // ✅ reset visuel (important UX)
  document.getElementById("remaining").value = remaining;

  document.getElementById("creditModal").style.display = "none";

  renderCart(); // ✅ rafraîchit affichage total crédit
}

function filterCredits(credits) {

  const search = document
    .getElementById("searchCredit")
    ?.value
    ?.toLowerCase()
    ?.trim() || "";

  if (!search) return credits;

  const clean = s => (s || "")
    .toLowerCase()
    .replace(/\s+/g, "");

  return credits.filter(c =>
    clean(c.clientName).includes(clean(search)) ||
    clean(c.clientPhone).includes(clean(search)) ||
    clean(c.invoiceNumber).includes(clean(search))
  );
}



function renderCreditDashboard() {

  const container = document.getElementById("creditList");
  const totalDiv = document.getElementById("totalCredit");

  container.innerHTML = "";

  let totalCredit = 0;

  const today = new Date();

  const credits = [];

  sales.forEach((sale, index) => {

    if (sale.payment && sale.payment.type === "credit") {

      //const remaining = sale.payment.remaining || 0;
      // ✅ recalcul total NET depuis les items
      const totalNet = (sale.items || []).reduce((sum, item) => {
        const brut = item.price * item.quantity;
        const remise = item.remise || 0;
        return sum + (brut - remise);
      }, 0);

      // ✅ total payé
      const totalPaid = (sale.payment.payments || [])
        .reduce((sum, p) => sum + (p.amount || 0), 0);

      // ✅ ✅ remaining fiable
      const remaining = Math.max(0, totalNet - totalPaid);

      // ✅ garder TOUS les crédits
      credits.push({
        index,
        invoiceNumber: sale.invoiceNumber || "",
        ...sale.payment,
        remaining,
        total: totalNet, // ✅ AJOUT IMPORTANT
        payments: sale.payment.payments || []// ✅ sécurité
      });


      // ✅ total seulement si restant
      if (remaining > 0) {
        totalCredit += remaining;
      }

    }

  });

  //FILTRE CREDITS

  const filteredCredits = filterCredits(credits);

  // ✅ TRI
  //credits.sort((a, b) => {

  filteredCredits.sort((a, b) => {

    const today = new Date();

    const dateA = a.dueDate ? new Date(a.dueDate) : new Date("2100-01-01");
    const dateB = b.dueDate ? new Date(b.dueDate) : new Date("2100-01-01");

    const aPaid = a.remaining <= 0;
    const bPaid = b.remaining <= 0;

    const aLate = dateA < today && !aPaid;
    const bLate = dateB < today && !bPaid;

    // ✅ 1. EN RETARD en premier
    if (aLate && !bLate) return -1;
    if (!aLate && bLate) return 1;

    // ✅ 2. ENSUITE crédits actifs (non payés)
    if (!aPaid && bPaid) return -1;
    if (aPaid && !bPaid) return 1;

    // ✅ 3. TRI PAR DATE
    return dateA - dateB;

  });

  const table = document.getElementById("creditList").closest("table");
  const mobile = document.getElementById("creditMobileList");

  if (table)
    table.style.display = "none";
  if (mobile)
    mobile.style.display = "flex";

  // ✅ on envoie les données déjà calculées
  renderCreditMobile(credits, totalCredit);

  return; // ✅ PLus d'affichage tableau un affichage unique mobile/desktop

}


async function addPayment(index) {

  const sale = sales[index];

  if (!sale.payment || sale.payment.type !== "credit") return;

  // ✅ calcul réel avant affichage
  const totalPaid = (sale.payment.payments || [])
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const total = sale.payment.total || 0;
  const remaining = Math.max(0, total - totalPaid);

  // ✅ si déjà payé → block
  if (remaining <= 0) {
    alert("✅ Ce crédit est déjà soldé");
    return;
  }

  closeCreditPaymentModal();

  currentCreditIndex = index;
  currentRemainingAmount = remaining;

  const creditCurrencySelect = document.getElementById("creditPaymentCurrency");
  const preferredCurrency = localStorage.getItem("creditPaymentCurrency") || getCheckoutCurrency();
  creditCurrencySelect.value = getCurrencyRate(preferredCurrency) ? preferredCurrency : "GNF";
  onCreditPaymentCurrencyChange();

  document.getElementById("creditRemainingLabel").textContent =
    `💰 Montant restant : ${formatPaymentSummary(remaining, creditCurrencySelect.value)}`;

  const amountInput = document.getElementById("creditPaymentAmount");
  amountInput.value = "";
  amountInput.step = creditCurrencySelect.value === "GNF" ? "1" : "0.01";
  amountInput.max = String(convertGnfToCurrency(remaining, creditCurrencySelect.value));

  document.getElementById("creditPaymentModal").style.display = "flex";

  return;

}

// Enregistrement credit paiement
async function saveCreditPayment() {

  const amount = Number(document.getElementById("creditPaymentAmount")?.value || 0);
  const currency = document.getElementById("creditPaymentCurrency")?.value || "GNF";
  const exchangeRate = getCurrencyRate(currency);
  const amountGnf = getAppliedGnfAmount(amount, currency, currentRemainingAmount);

  if (!exchangeRate || amountGnf === null || !amount || amount <= 0) {

    showToast("❌ Montant invalide");

    return;
  }

  if (amount > convertGnfToCurrency(currentRemainingAmount, currency)) {

    showToast(`❌ Le montant dépasse la dette (${formatPaymentSummary(currentRemainingAmount, currency)})`);
    return;
  }

  const paymentMethod = document.querySelector('input[name="creditPaymentMethod"\]:checked')?.value;

  const checkBank = document.getElementById("checkBank")?.value.trim() || "";

  const checkNumber = document.getElementById("checkNumber")?.value.trim() || "";

  const checkDate = document.getElementById("checkDate")?.value || "";

  // ✅ Validation chèque
  if (paymentMethod === "check") {

    if (!checkBank) {
      showToast("❌ Veuillez renseigner la banque");
      return;
    }

    if (!checkNumber) {
      showToast("❌ Veuillez renseigner le numéro du chèque");
      return;
    }

    if (!checkDate) {
      showToast("❌ Veuillez renseigner la date du chèque");
      return;
    }

  }

  const sale =
    sales[currentCreditIndex];

  if (
    !sale ||
    !sale.payment ||
    sale.payment.type !== "credit"
  ) {

    showToast("❌ Crédit introuvable");

    return;
  }

  // ✅ init si vide
  if (!sale.payment.payments) {

    sale.payment.payments = [];

  }

  // ✅ ajout paiement
  sale.payment.payments.push({

    amount: amountGnf,
    currency,
    currencyAmount: amount,
    exchangeRate,
    roundingAdjustmentGnf:
      (convertCurrencyToGnf(amount, currency) || 0) - amountGnf,
    date:
      new Date().toISOString(),
    paymentMethod,
    created_by: localStorage.getItem("username") || "Inconnu",

    bankName:
      paymentMethod === "check"
        ? checkBank
        : "",
    chequeNumber:
      paymentMethod === "check"
        ? checkNumber
        : "",
    chequeDate:
      paymentMethod === "check"
        ? checkDate
        : ""

  });

  // ✅ recalcul
  const total =
    sale.payment.total || 0;

  const totalPaid =
    sale.payment.payments.reduce(
      (sum, p) =>
        sum + Number(p.amount || 0),
      0
    );

  const remaining =
    Math.max(
      0,
      total - totalPaid
    );

  sale.payment.remaining =
    remaining;

  sale.payment.status =
    remaining <= 0
      ? "PAYÉ"
      : "EN ATTENTE";

  sale.status =
    remaining <= 0
      ? "paid"
      : "pending";

  sale.updated_at =
    new Date().toISOString();

  try {

    // ✅ Sauvegarde locale
    await db.sales.put({
      ...sale,
      pending_sync: false
    });

    // ✅ Synchronisation Supabase
    const savedSale =
      await updateSaleSupabase(
        sale
      );

    if (savedSale) {

      await db.sales.put(
        mapSale(savedSale)
      );

    } else {

      await db.sales.put({
        ...sale,
        pending_sync: true,
        sync_action: "update"
      });

      console.warn(
        "📴 Vente enregistrée localement - synchronisation en attente"
      );

    }

  } catch (error) {

    console.error(
      "Erreur mise à jour vente",
      error
    );

    await db.sales.put({
      ...sale,
      pending_sync: true,
      sync_action: "update"
    });

  }

  closeCreditPaymentModal();

  renderCreditDashboard();

  showToast("✅ Paiement enregistré");

}

// Function close modal paiement crédit

function closeCreditPaymentModal() {

  document.getElementById("creditPaymentModal").style.display = "none";

  document.getElementById("creditPaymentAmount").value = "";

  document.getElementById("creditRemainingLabel").textContent = "";

  document.getElementById("checkBank").value = "";

  document.getElementById("checkNumber").value = "";

  document.getElementById("checkDate").value = "";

  document.getElementById("checkFields").style.display = "none";

  const cashRadio = document.getElementById("payCash");

  if (cashRadio) {
    cashRadio.checked = true;
  }

  currentCreditIndex = null;
  currentRemainingAmount = 0;

}

// Mode de paiement Radio
function getPaymentMethod() {
  const selected = document.querySelector('input[name="paymentMethod"]:checked');
  return selected ? selected.value : "cash";
}

// Open credit payement modal
function openCreditPaymentModal(index, remaining) {
  currentCreditIndex = index;

  document.getElementById("creditPaymentAmount").value = "";

  document.getElementById("creditPaymentModal").style.display = "flex";
}

// Afficher les champs chèque si paiement par chèque
document
  .querySelectorAll(
    'input[name="creditPaymentMethod"]'
  )
  .forEach(radio => {

    radio.addEventListener(
      "change",
      () => {

        const method =
          document.querySelector(
            'input[name="creditPaymentMethod"\]:checked'
          )?.value;

        document.getElementById(
          "checkFields"
        ).style.display =
          method === "check"
            ? "block"
            : "none";

      }
    );

  });



document.getElementById("paidNow").addEventListener("input", function () {

  const total = cart.reduce((sum, i) => {
    const brut = i.price * i.quantity;
    const remise = Math.min(i.remise || 0, brut);
    return sum + (brut - remise);
  }, 0);

  const paid = convertCurrencyToGnf(
    Number(this.value) || 0,
    getCheckoutCurrency()
  ) || 0;

  const remaining = total - paid;

  document.getElementById("remaining").value =
    remaining >= 0 ? remaining : 0;
});


document.addEventListener("DOMContentLoaded", () => {

  const savedCart = localStorage.getItem("cart");

  if (savedCart) {
    cart = JSON.parse(savedCart);
  }

  renderCart();
  updateCartBadge();

});

/************************************************************
 * Gestion de rôle
 ************************************************************/

document.addEventListener("DOMContentLoaded", () => {

  const role = localStorage.getItem("userRole");

  if (role === "vendeur") {

    const btnHistory = document.getElementById("btnHistory");
    const btnStats = document.getElementById("btnStats");

    if (btnHistory) btnHistory.style.display = "none";
    if (btnStats) btnStats.style.display = "none";
  }

});