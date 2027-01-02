/************************************************************
 * 🧠 MODULE : UTILITAIRES
 * ==========================================================
 * 🎯 RESPONSABILITÉS :
 * - Formatage des prix et nombres
 * - Formatage des dates
 * - Calculs KPI (évolution, pourcentage)
 * - Gestion des périodes (mois N, N-1, N-12)
 * - Fonctions génériques réutilisables
 *
 * 🔹 Format :
 * - formatPrice()              → format prix UI (FR)
 * - formatPricePDF()           → format prix PDF (arrondi)
 * - formatDate()               → format date FR
 *
 * 🔹 KPI / Couleurs :
 * - getPercentColor()          → couleur selon %
 * - getEvolution()             → évolution %
 *
 * 🔹 Dates :
 * - formatMonthLabel()         → mois lisible (Juin 2026)
 * - getPreviousMonth()         → mois N-1
 * - getSameMonthLastYear()     → mois N-12
 *
 * 🔹 Analyse :
 * - getTopProductsWithTie()    → top produits avec égalités
 *
 ************************************************************/
window.addEventListener("online", async () => {

  console.log("🌐 Retour online");

  await checkCurrentUserStatus();

});

const supabaseClient = supabase.createClient(
  "https://amtlfqzhuqwrudaachvy.supabase.co",
  "sb_publishable_fc5s-5QrMhO9Daiw-ADDcQ_OA6HRPpD"
);

/************************************************************
 * ON RECUPERE LE PROFIL ADMIN
 ***********************************************************/

async function getCurrentProfile() {

  const username = localStorage.getItem("username");

  if (!username) {
    return null;
  }

  // ✅ Mode offline
  if (!navigator.onLine) {

    const profiles = await db.profiles.toArray();

    const profile =
      profiles.find(
        p => p.username === username
      );

    return profile || null;

  }

  try {

    const { data, error } =
      await supabaseClient
        .from("profiles")
        .select("*")
        .eq("username", username)
        .single();

    if (error) {

      console.error(error);

      return null;

    }

    await db.profiles.put(data);

    return data;

  } catch (error) {

    console.error(error);

    const profiles = await db.profiles.toArray();

    const profile =
      profiles.find(
        p => p.username === username
      );

    return profile || null;

  }

}


/************************************************************
 * SUPPER-ADMIN
 ***********************************************************/
function isSuperAdmin() {

  return (
    localStorage.getItem("userRole") ===
    "super_admin"
  );

}

async function initCurrentUserContext() {

  //console.log("🚀 initCurrentUserContext");

  const isAllowed = await checkCurrentUserStatus();

  //console.log("isAllowed =", isAllowed);

  if (!isAllowed) return false;

  await loadCurrentShop();

  return true;
}

//ACTIVITE UTILISATEUR
function updateLastActivity() {
  localStorage.setItem("lastActivity", Date.now());
}

/************************************************************
 * CHARGE LES MAGS DE L'UTILISATEUR CONNECTE
 ***********************************************************/

async function loadCurrentShop() {

  // ✅ Mode offline
  if (!navigator.onLine) {

    //console.log("📴 Offline détecté - lecture locale");

    const profiles = await db.profiles.toArray();

    const profile = profiles[0];

    if (!profile?.shop_id) {
      return null;
    }

    const shop = await db.shops.get(profile.shop_id);

    if (!shop) {
      return null;
    }

    if (!isSuperAdmin() && shop.active === false) {
      return {
        suspended: true
      };

    }

    return shop;

  }

  try {

    const username = localStorage.getItem("username");

    if (!username) {
      return null;
    }

    // ✅ Profil utilisateur
    const {
      data: profile,
      error: profileError
    } = await supabaseClient
      .from("profiles")
      .select("shop_id")
      .eq("username", username)
      .single();

    if (profileError) {
      throw profileError;
    }

    if (!profile?.shop_id) {

      //console.log("🧹 Suppression storeInfo");

      localStorage.removeItem("storeInfo");

      return null;

    }

    // ✅ Magasin associé
    const {
      data: shop,
      error: shopError
    } = await supabaseClient
      .from("shops")
      .select("*")
      .eq("id", profile.shop_id)
      .single();

    if (shopError || !shop) {
      throw shopError;
    }

    // ✅ Sauvegarde locale
    await db.shops.put(shop);

    //console.log("✅ Shop sauvegardé dans IndexedDB");

    // ✅ Compatibilité temporaire
    localStorage.setItem("storeInfo", JSON.stringify(shop));

    if (
      !isSuperAdmin() && shop.active === false) {

      return {
        suspended: true
      };

    }

    return shop;

  } catch (error) {

    console.warn("⚠️ Erreur réseau - lecture locale");

    const profiles = await db.profiles.toArray();

    const profile = profiles[0];

    if (!profile?.shop_id) {
      return null;
    }

    const shop = await db.shops.get(profile.shop_id);

    if (!shop) {
      return null;
    }

    if (!isSuperAdmin() && shop.active === false) {

      return {
        suspended: true
      };

    }

    return shop;

  }

}

//FONCTION FORCE LOGOUT POUR MAGASIN DESACTIVE
async function forceLogout() {

  try {
    await supabaseClient.auth.signOut();
  } catch (e) {
    console.warn(e);
  }

  localStorage.removeItem("isLoggedIn");
  localStorage.removeItem("username");
  localStorage.removeItem("userRole");
  localStorage.removeItem("userId");

  window.location.href = "login";
}

function showError(message) {
  showToast(message, "error");
}
/************************************************************
 * AFFICHE UNE NOTIFICATION TEMPORAIRE A L'UTILISATEUR
 ***********************************************************/
function showToast(message, type = "info") {

  const toast = document.getElementById("toast");

  if (!toast) return;

  toast.innerText = message;

  // ✅ couleur selon type
  switch (type) {
    case "success":
      toast.style.background = "#28a745";
      break;
    case "error":
      toast.style.background = "#dc3545";
      break;
    case "warning":
      toast.style.background = "#ff9800";
      break;
    default:
      toast.style.background = "#333";
  }

  // ✅ afficher
  toast.classList.add("show");
  //console.log("Toast affiché", toast);

  // ✅ cacher après 2.5s
  setTimeout(() => {
    toast.classList.remove("show");
  }, 2500);
}


/************************************************************
 * FORMAT WHATSAPP PHONE
 ***********************************************************/
function formatWhatsAppPhone(phone) {

  let cleanPhone = phone.replace(/\D/g, "");

  // Déjà au format international
  if (cleanPhone.startsWith("224")) {
    return cleanPhone;
  }

  // Format local : 0622123456
  if (cleanPhone.startsWith("0")) {
    return "224" + cleanPhone.substring(1);
  }

  // Format local : 622123456
  return "224" + cleanPhone;
}

//INFO MAGASIN 

function getStoreInfo() {

  const store = JSON.parse(localStorage.getItem("storeInfo"));

  return store || {
    name: "MON SHOP",
    phone: "",
    address: ""
  };
}
// ✅ transforme username → email technique
function toEmail(username) {
  return username.trim().toLowerCase() + "@posapp.com";
}
function getPaymentSplit(sale) {

  const saleTotal = sale.payment?.total || sale.total || 0;

  let totalPaid = 0;

  if (sale.payment?.type === "credit") {
    const payments = sale.payment.payments || [];
    totalPaid = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
  } else {
    totalPaid = saleTotal;
  }

  return {
    encaisse: totalPaid,
    credit: saleTotal - totalPaid
  };
}

/************************************************************
* 💰 FORMAT PRIX (UI)
* ----------------------------------------------------------
* - format français
* - 2 décimales
* - remplace virgule par point
************************************************************/
function formatPrice(value) {
  return Number(value)
    .toLocaleString("fr-FR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })
    .replace(",", "."); // ✅ remplace la virgule par un point
}

/* ==========================================
  FUNCTION DEVISE
========================================== */

function getCurrencySymbol(devise) {
  switch (devise) {
    case 'EUR':
      return '€';
    case 'USD':
      return '$';
    default:
      return 'GNF';
  }
}

function formatCurrency(amount, devise = 'GNF') {
  return `${formatPricePDF(amount)} ${getCurrencySymbol(devise)}`;
}

function getCurrencyRate(currency) {
  if (currency === "GNF") return 1;
  const shop = JSON.parse(localStorage.getItem("storeInfo") || "null");
  const rate = Number(
    currency === "EUR" ? shop?.eur_gnf_rate : currency === "USD" ? shop?.usd_gnf_rate : null
  );
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

function convertGnfToCurrency(amount, currency) {
  const rate = getCurrencyRate(currency);
  if (!rate) return null;
  if (Number(amount) <= 0) return 0;
  return Math.max(
    0.01,
    Math.round((Number(amount) / rate + Number.EPSILON) * 100) / 100
  );
}

function convertCurrencyToGnf(amount, currency) {
  const rate = getCurrencyRate(currency);
  return rate
    ? Math.round((Number(amount) * rate + Number.EPSILON) * 100) / 100
    : null;
}

function getAppliedGnfAmount(amount, currency, amountDue) {
  const converted = convertCurrencyToGnf(amount, currency);
  if (converted === null) return null;

  if (currency !== "GNF" && amount >= convertGnfToCurrency(amountDue, currency)) {
    return amountDue;
  }
  return Math.min(converted, amountDue);
}

function getPaymentCurrency() {
  return document.getElementById("paymentCurrency")?.value || "GNF";
}

function initPaymentCurrencyOptions() {
  for (const id of ["paymentCurrency", "creditPaymentCurrency"]) {
    const select = document.getElementById(id);
    if (!select) continue;

    for (const currency of ["EUR", "USD"]) {
      const option = select.querySelector(`option[value="${currency}"]`);
      const available = Boolean(getCurrencyRate(currency));
      option.disabled = !available;
      option.title = available
        ? ""
        : "Configurez le taux dans les paramètres de la boutique.";
    }

    if (id === "paymentCurrency") {
      const selected = localStorage.getItem("paymentCurrency") || "GNF";
      select.value = getCurrencyRate(selected) ? selected : "GNF";
    } else {
      const selected = localStorage.getItem("creditPaymentCurrency") || getPaymentCurrency();
      select.value = getCurrencyRate(selected) ? selected : "GNF";
    }
  }

  onPaymentCurrencyChange();
  onCreditPaymentCurrencyChange();
}

function formatGnfCurrency(amount) {
  return `${formatPrice(amount)} GNF`;
}

function formatCurrencyAmount(amount, currency) {
  return `${formatPrice(amount)} ${getCurrencySymbol(currency)}`;
}

function formatGnfInCurrency(amount, currency) {
  const converted = convertGnfToCurrency(amount, currency);
  return converted === null
    ? formatGnfCurrency(amount)
    : formatCurrencyAmount(converted, currency);
}

function formatPaymentSummary(amount, currency = getPaymentCurrency()) {
  if (currency === "GNF") return formatGnfCurrency(amount);
  return `${formatGnfInCurrency(amount, currency)} (équiv. ${formatGnfCurrency(amount)})`;
}

function formatRecordedPayment(payment) {
  if (payment?.currency && payment.currencyAmount !== undefined) {
    return formatCurrencyAmount(payment.currencyAmount, payment.currency);
  }
  return formatGnfCurrency(payment?.amount ?? payment?.total ?? 0);
}

function formatPaymentTender(payment) {
  if (!payment) return "Non renseigné";
  if (payment.type !== "credit") return formatRecordedPayment(payment);

  const payments = payment.payments || [];
  return payments.length
    ? payments.map(formatRecordedPayment).join(" + ")
    : "Aucun versement";
}

function formatRecordedPaymentPDF(payment) {
  if (payment?.currency && payment.currencyAmount !== undefined) {
    return formatCurrency(payment.currencyAmount, payment.currency);
  }
  return `${formatPricePDF(payment?.amount ?? payment?.total ?? 0)} GNF`;
}

function formatPaymentTenderPDF(payment) {
  if (!payment) return "Non renseigné";
  if (payment.type !== "credit") return formatRecordedPaymentPDF(payment);

  const payments = payment.payments || [];
  return payments.length
    ? payments.map(formatRecordedPaymentPDF).join(" + ")
    : "Aucun versement";
}

/************************************************************
 * 💰 FORMAT PRIX (PDF)
 * ----------------------------------------------------------
 * - arrondi
 * - séparateur milliers espace
 ************************************************************/
/*function formatPricePDF(value) {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}*/

function formatPricePDF(value) {

  return Number(value || 0)
    .toFixed(2)
    .replace(
      /\B(?=(\d{3})+(?!\d))/g,
      " "
    );
}

/************************************************************
 * 📅 FORMAT DATE
 * ----------------------------------------------------------
 * - convertit en format FR lisible
 ************************************************************/
function formatDate(date) {

  return new Date(date).toLocaleDateString("fr-FR");
}

function formatDateFR(date) {
  const d = new Date(date);

  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
}
/************************************************************
 * 📅 FORMAT DATE
 * ----------------------------------------------------------
 * - format ticket jour
 ************************************************************/

function formatTicketDay(date) {

  return new Date(date)
    .toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "2-digit",
      month: "long"
    });

}

/************************************************************
 * 🎨 COULEUR SELON POURCENTAGE
 * ----------------------------------------------------------
 * - vert : >= 40%
 * - orange : >= 20%
 * - rouge : < 5%
 ************************************************************/
function getPercentColor(percent) {

  percent = Number(percent);

  if (percent >= 40) return "#27ae60"; // ✅ fort (vert)
  if (percent >= 20) return "#f39c12"; // ✅ moyen (orange)
  if (percent < 5) return "#e74c3c";   // ✅ faible (rouge)

  return "black"; // ✅ normal
}

/************************************************************
 * 📅 FORMAT MOIS LISIBLE
 * ----------------------------------------------------------
 * Exemple : "2026-06" → "juin 2026"
 ************************************************************/
function formatMonthLabel(monthValue) {
  if (!monthValue) return "";

  const [year, month] = monthValue.split("-");

  const date = new Date(year, month - 1);

  return date.toLocaleString("fr-FR", {
    month: "long",
    year: "numeric"
  });
}

/************************************************************
 * ⬅️ MOIS PRÉCÉDENT
 * ----------------------------------------------------------
 * Exemple : "2026-06" → "2026-05"
 ************************************************************/
function getPreviousMonth(monthValue) {
  const [year, month] = monthValue.split("-").map(Number);

  const date = new Date(year, month - 1);
  date.setMonth(date.getMonth() - 1);

  const y = date.getFullYear();
  const m = (date.getMonth() + 1).toString().padStart(2, "0");

  return `${y}-${m}`;
}

/************************************************************
 * 📈 CALCUL ÉVOLUTION (%)
 * ----------------------------------------------------------
 * - retourne variation entre deux valeurs
************************************************************/
function getEvolution(current, prev) {
  if (!prev) return "0%";

  const diff = ((current - prev) / prev) * 100;
  return diff.toFixed(1) + "%";
}


/************************************************************
 * 📅 MÊME MOIS ANNÉE PRÉCÉDENTE
 * ----------------------------------------------------------
 * Exemple : "2026-06" → "2025-06"
 ************************************************************/
function getSameMonthLastYear(monthValue) {
  const [year, month] = monthValue.split("-");
  return `${Number(year) - 1}-${month}`;
}

/************************************************************
 * 🏆 TOP PRODUITS AVEC ÉGALITÉ
 * ----------------------------------------------------------
 * - retourne top N produits
 * - inclut égalités sur dernière position
************************************************************/
function getTopProductsWithTie(stats, limit = 3) {

  const sorted = Object.entries(stats)
    .sort((a, b) => b[1] - a[1]);

  if (sorted.length === 0) return [];

  const result = [];
  let rankValue = null;

  for (let i = 0; i < sorted.length; i++) {

    const [name, qty] = sorted[i];

    if (i < limit) {
      result.push([name, qty]);
      rankValue = qty;
    }
    else if (qty === rankValue) {
      // ✅ inclure égalité
      result.push([name, qty]);
    }
    else {
      break;
    }
  }

  return result;
}

function formatDateISO(date) {

  if (!date) return "-";

  const d = new Date(date);

  if (isNaN(d)) return "-";

  return d.toISOString().split("T")[0]; // ✅ YYYY-MM-DD
}

function calcDiff(current, previous) {

  if (!previous || previous === 0) {
    return "—";
  }

  const diff = ((current - previous) / previous) * 100;

  const formatted = diff.toFixed(1);

  return diff > 0
    ? `+${formatted}%`
    : `${formatted}%`;
}


function colorDiff(value) {

  if (value === "—") return "gray";

  return value.startsWith("-") ? "red" : "green";
}

/************************************************************
 * VERIFIE SI L'UTILISATEUR CONNECTE EST TOUJOURS ACTIF.
 * RETOURNE TRUE SI ACCES AUTORISE
 ***********************************************************/

async function checkCurrentUserStatus() {

  const username = localStorage.getItem("username");

  if (!username) {
    return true;
  }

  try {

    const { data, error } =
      await supabaseClient
        .from("profiles")
        .select("active")
        .eq("username", username)
        .single();

    if (error) {
      throw error;
    }

    if (!data?.active) {

      showToast(
        "⛔ Votre compte a été désactivé", "error");

      setTimeout(async () => {
        await logout();
      }, 1500);

      return false;

    }

    return true;

  } catch (error) {

    console.warn("📴 Vérification locale du profil");

    const profiles = await db.profiles.toArray();

    const profile =
      profiles.find(
        p => p.username === username
      );

    if (!profile) {
      return true;
    }

    if (profile.active === false) {

      showToast(
        "⛔ Votre compte a été désactivé", "error");

      return false;

    }

    return true;

  }

}

/************************************************************
 * Premiere lettre de chaque mot en majuscule
 ***********************************************************/
function capitalizeWords(text) {

  if (!text) return "";

  return text
    .trim()
    .toLowerCase()
    .split(" ")
    .filter(word => word)
    .map(
      word =>
        word.charAt(0).toUpperCase() +
        word.slice(1)
    )
    .join(" ");
}


function parseFrenchDate(dateStr) {

  if (!dateStr) {
    return new Date().toISOString();
  }

  const [datePart, timePart] = dateStr.split(" ");

  const [day, month, year] = datePart.split("/");

  return new Date(
    `${year}-${month}-${day}T${timePart}`
  ).toISOString();
}


/************************************************************
 * Fonction de génération de numéro de facture
 ***********************************************************/
function generateInvoiceNumber() {

  const today =
    new Date()
      .toISOString()
      .slice(0, 10)
      .replaceAll("-", "");

  const countToday =
    sales.filter(s => {

      const saleDate =
        new Date(s.date)
          .toISOString()
          .slice(0, 10)
          .replaceAll("-", "");

      return saleDate === today;

    }).length + 1;

  return `FAC-${today}-${String(countToday).padStart(4, "0")}`;

}


/************************************************************
 * Fonction de filtre entre deux dates
 ***********************************************************/
function isInPeriod(date, fromDate, toDate) {

  const d = new Date(date);

  if (fromDate) {
    const from = new Date(fromDate);
    from.setHours(0, 0, 0, 0);

    if (d < from) return false;
  }

  if (toDate) {
    const to = new Date(toDate);
    to.setHours(23, 59, 59, 999);

    if (d > to) return false;
  }

  return true;
}
