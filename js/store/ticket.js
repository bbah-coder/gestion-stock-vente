/************************************************************
 * 🧠 Tickets client et Mouvement de caisse
************************************************************/

let cashVisibleCount = 5; //✅ 4 cartes par défaut à afficher pour les mouvement de caisse

const ticketPerPage = 5;
let visibleTicketCount = ticketPerPage;

//INITIALISATION SEARCH TICKET VALUE INPUT
const input = document.getElementById("searchPhoneTicket");
const clearBtn = document.getElementById("clearSearch");

if (input && !input.dataset.bound) {
  input.addEventListener("input", () => {
    visibleTicketCount = ticketPerPage;
    renderTickets();
  });
  input.dataset.bound = "true"; // ✅ évite doublons
}

if (input && clearBtn) {

  // ✅ affichage croix
  input.addEventListener("input", () => {

    if (input.value) {
      clearBtn.parentElement.classList.add("active");
    } else {
      clearBtn.parentElement.classList.remove("active");
    }

  });

  // ✅ clic croix
  clearBtn.addEventListener("click", () => {
    input.value = "";
    clearBtn.parentElement.classList.remove("active");

    visibleTicketCount = ticketPerPage;
    renderTickets();
  });

}


/*NORMALISATION TICKETS*/

async function getTickets() {

  //const sales = JSON.parse(localStorage.getItem("sales") || "[]");
  const sales = await loadSales();

  return sales.map(s => ({

    //id: s.id || Date.now(),
    //id: s.id,
    id: s.id || (new Date(s.date).getTime()),

    date: s.date,
    time: s.time || "",

    // ✅ ✅ FIX ICI
    payment: s.payment?.type || "cash",
    paymentDetails: s.payment || null,

    total: s.total || 0,

    remise: s.totalRemise || 0,
    credit: s.payment?.remaining || 0,

    items: s.items || [],

    invoiceNumber: s.invoiceNumber,

    clientName: s.clientName,

    clientPhone: s.clientPhone || s.payment?.clientPhone || "",
    user: s.user

  }));

}

/* ✅ HELPER PAIEMENT */
function getPaymentLabel(mode) {

  switch (mode) {
    case "cash": return "💵 Comptant";
    case "credit": return "📋 Crédit";
    case "mobile": return "📱 Mobile";
    default: return "Autre";
  }

}

/* ✅ RENDER TICKETS PRO */
async function renderTickets() {

  const tickets = await getTickets();


  const list = document.getElementById("ticketList");
  list.innerHTML = "";

  const dateFilter = document.getElementById("ticketDate").value;
  const paymentFilter = document.getElementById("ticketPayment").value;

  // ✅ GLOBAL DATE (UNE SEULE FOIS)
  const today = new Date().toISOString().split("T")[0];

  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = yesterdayDate.toISOString().split("T")[0];

  // ✅ FILTRE
  // ✅ nettoyer les valeurs
  const clean = (str) =>
    (str || "").toLowerCase().replace(/\s+/g, "");

  // ✅ valeur recherche
  const searchPhoneRaw = document
    .getElementById("searchPhoneTicket")
    ?.value || "";

  const searchPhone = clean(searchPhoneRaw);

  // ✅ filtre
  const filtered = tickets.filter(t => {

    //console.log(t.clientPhone);

    const ticketDate = new Date(t.date).toISOString().split("T")[0];

    const matchDate =
      !dateFilter ? true : ticketDate === dateFilter;

    const matchPayment =
      paymentFilter === "all" || t.payment === paymentFilter;

    // ✅ ✅ NOUVEAU FILTRE TÉLÉPHONE, CLIENT, N° FACTURE

    const phone =
      clean(t.clientPhone || "");

    const clientName =
      clean(t.clientName || "");

    const invoiceNumber =
      (t.invoiceNumber || "")
        .toLowerCase();

    const search =
      searchPhone.toLowerCase();

    const matchSearch =
      !search
        ? true
        : phone.includes(search)
        || clientName.includes(search)
        || invoiceNumber.includes(search);

    //return matchDate && matchPayment && matchPhone;
    return matchDate && matchPayment && matchSearch;
  });


  // ✅ TRI (plus récent en haut)
  filtered.sort((a, b) => {
    return new Date(b.date) - new Date(a.date);

  });

  // ✅ PAGINATION
  const visible = filtered.slice(0, visibleTicketCount);

  /*GROUPER PAR MOIS*/
  const grouped = {};

  visible.forEach(t => {

    const dateObj = new Date(t.date);

    const key = dateObj.getFullYear() + "-" + (dateObj.getMonth() + 1);

    const label = dateObj.toLocaleString("fr-FR", {
      month: "long",
      year: "numeric"
    });

    if (!grouped[key]) {
      grouped[key] = {
        label,
        tickets: []
      };
    }

    grouped[key].tickets.push(t);
  });

  // ✅ AFFICHAGE VIDE
  if (visible.length === 0) {

    const empty = document.createElement("div");
    empty.className = "ticket-empty";

    if (dateFilter) {
      empty.innerHTML = `
      📭 Aucun ticket pour cette date<br>
      <small>Essayez une autre date ou changez le filtre</small>
    `;
    } else {
      empty.innerHTML = `
      📭 Aucun ticket trouvé<br>
      <small>Vérifiez vos filtres</small>
    `;
    }

    list.appendChild(empty);

    // ✅ cacher bouton
    const btn = document.getElementById("ticketLoadMore");
    if (btn?.parentElement) {
      btn.parentElement.style.display = "none";
    } else if (btn) {
      btn.style.display = "none";
    }

    return;
  }

  Object.values(grouped)
    .sort((a, b) => new Date(b.tickets[0].date) - new Date(a.tickets[0].date))
    .forEach(group => {

      const header = document.createElement("div");
      header.className = "ticket-month";
      header.textContent = group.label.toUpperCase();

      list.appendChild(header);

      const dayGroups = {};

      group.tickets.forEach(t => {

        const dayKey = new Date(t.date)
          .toISOString()
          .split("T")[0];

        if (!dayGroups[dayKey]) {

          dayGroups[dayKey] = [];

        }

        dayGroups[dayKey].push(t);

      });

      Object.entries(dayGroups)
        .sort((a, b) => new Date(b[0]) - new Date(a[0]))
        .forEach(([dayKey, dayTickets]) => {

          const dayHeader =
            document.createElement("div");

          dayHeader.className =
            "ticket-day";

          dayHeader.textContent =
            formatTicketDay(dayKey);

          list.appendChild(dayHeader);

          dayTickets.forEach(t => {

            const card =
              document.createElement("div");

            card.className = "ticket-card";

            const dateObj =
              new Date(t.date);

            const time =
              dateObj.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
              });

            const hasWholesale = t.items?.some(
              item => item.isWholesale
            );

            card.innerHTML = `
        <div class="ticket-header">

         <span class="ticket-title">
            📄 Ticket
                 ${hasWholesale
                ? `<span class="ticket-gros">📦 Gros</span>`
                : `<span class="ticket-detail">🛒 Détail</span>`
              }
         </span>

          <span class="ticket-date-right">
            ${time}
          </span>

        </div>

        <div class="ticket-payment">
          Paiement :
          ${getPaymentLabel(t.payment)}
        </div>

        <div class="ticket-total">
          💰 ${formatGnfCurrency(t.total)}
        </div>
        <div class="ticket-payment">
          Reçu : ${formatPaymentTender(t.paymentDetails)}
        </div>

        <div class="ticket-actions">
          <button onclick="showTicketDetail('${t.id}')">
            Voir
          </button>

          <button onclick="exportTicketPDF('${t.id}')">
            Ticket
          </button>

          <button onclick="generateInvoicePDF('${t.id}')">
           📄 Facture
         </button>

        </div>
      `;

            list.appendChild(card);

          });

        });

    });

  // ✅ BOUTON LOAD MORE
  const btn = document.getElementById("ticketLoadMore");
  const remaining = filtered.length - visible.length;

  if (btn) {
    if (btn.parentElement) {
      btn.parentElement.style.display = remaining > 0 ? "flex" : "none";
    } else {
      btn.style.display = remaining > 0 ? "block" : "none";
    }
    btn.textContent = `Afficher plus (${remaining} restants)`;
  }
}


/* DETAIL TICKET */
async function showTicketDetail(id) {

  const tickets = await getTickets();

  const t = tickets.find(x => String(x.id) === String(id));

  //console.log("DETAIL TICKET:", t);

  if (!t) {
    showToast("❌ Ticket introuvable");
    return;
  }

  let text = `🧾 Ticket\n`;
  text += `📅 ${new Date(t.date).toLocaleString()}\n`;
  text += `Paiement : ${getPaymentLabel(t.payment)}\n\n`;

  let totalBrut = 0;

  if (!t.items || t.items.length === 0) {
    text += "Aucun produit ❌\n";
  } else {

    t.items.forEach(item => {

      //console.log(item);

      const qty = item.quantity || item.qty || 0;
      const price = item.price || 0;
      const subtotal = qty * price;

      totalBrut += subtotal;

      // ✅ NOUVEAU FORMAT PRO
      text += `${item.name} x ${qty}\n`;
      if (item.isWholesale) {
        text += `📦 Tarif gros appliqué\n`;
        text += `Prix gros : ${formatGnfCurrency(item.wholesalePrice)}\n`;
      } else {
        text += `🛒 Tarif détail appliqué\n`;
        text += `Prix détail : ${formatGnfCurrency(item.detailPrice)}\n`;
      }
      text += `${qty} x ${formatGnfCurrency(price)} = ${formatGnfCurrency(subtotal)}\n\n`;

    });
  }

  const remise = t.remise || 0;
  const credit = t.credit || 0;

  const totalNet = t.total || (totalBrut - remise);

  text += "-------------------------\n";
  text += `Total brut : ${formatGnfCurrency(totalBrut)}\n`;

  if (remise > 0) {
    text += `Remise : -${formatGnfCurrency(remise)}\n`;
  }

  if (t.payment === "credit") {

    const remaining = t.credit || 0;
    const total = t.total || totalBrut;

    const encaisse = total - remaining;

    if (encaisse > 0) {
      text += `✅ Payé : ${formatGnfCurrency(encaisse)}\n`;
    }

    if (remaining > 0) {
      text += `🟠 Reste à payer : ${formatGnfCurrency(remaining)}\n`;
    }
  }

  text += `\n✅ Total net : ${formatGnfCurrency(totalNet)}`;
  text += `\n💳 Reçu : ${formatPaymentTender(t.paymentDetails)}`;

  showToast(text);
}

/*PDF LABEL */

function getPaymentLabelPDF(mode) {
  switch (mode) {
    case "cash": return "COMPTANT";
    case "credit": return "CREDIT";
    case "mobile": return "MOBILE";
    default: return "AUTRE";
  }
}

function cleanText(text) {
  return String(text)
    .replace(/[^\x00-\x7F€\u00e7\u00c7]/g, "") // ✅ supprime caractères corrompus
    .replace(/\s+/g, " ")         // ✅ nettoie espaces
    .trim();
}

/* EXPORT PDF */
async function exportTicketPDF(id) {

  const { jsPDF } = window.jspdf;

  const doc = new jsPDF({
    unit: "mm",
    format: [80, 150]
  });

  const tickets = await getTickets();
  const t = tickets.find(x => String(x.id) === String(id));

  const store = getStoreInfo();

  if (!t) {
    showToast("❌ Ticket introuvable");
    return;
  }

  let y = 6;

  const date = new Date(t.date);

  // ✅ HEADER
  // ✅ NOM MAGASIN
  // ✅ NOM MAGASIN
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(store.name || "MON SHOP", 40, y, { align: "center" });

  y += 5;

  // ✅ TELEPHONE
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  if (store.phone) {
    doc.text(`Tel: ${store.phone}`, 40, y, { align: "center" });
    y += 4;
  }

  // ✅ ADRESSE
  if (store.address) {
    doc.text(store.address, 40, y, { align: "center" });
    y += 4;
  }

  // ✅ séparation visuelle
  y += 2;
  doc.text("------------------------------", 40, y, { align: "center" });

  y += 6;

  doc.setFontSize(10);
  doc.text(cleanText(`Vendeur #${t.user}`), 40, y, { align: "center" });
  //doc.text(cleanText(`Ticket #${t.id}`), 40, y, { align: "center" });

  y += 5;
  doc.text(
    cleanText(`Facture : ${t.invoiceNumber || "-"}`),
    40,
    y,
    { align: "center" }
  );

  y += 5;
  doc.text(
    cleanText(`${date.toLocaleDateString()} ${date.toLocaleTimeString()}`),
    40,
    y,
    { align: "center" }
  );

  y += 5;
  doc.text(cleanText(getPaymentLabelPDF(t.payment)), 40, y, { align: "center" });

  // ✅ LIGNE
  y += 5;
  doc.text("----------------------------------------------------------", 5, y);

  // ✅ PRODUITS
  y += 6;

  let totalBrut = 0;

  (t.items || []).forEach(item => {

    const qty = item.quantity ?? item.qty ?? 0;
    const price = item.price ?? 0;

    const subtotal = qty * price;
    totalBrut += subtotal;

    // ✅ NOM PRODUIT
    // Produit
    doc.setFont(undefined, "bold");
    doc.text(cleanText(item.name), 5, y);

    y += 5;

    // Ligne quantité
    doc.setFont(undefined, "normal");

    doc.text(
      cleanText(
        `${qty} x ${formatGnfCurrency(price)} = ${formatGnfCurrency(subtotal)}`
      ),
      5,
      y
    );

    y += 8;

  });

  // ✅ LIGNE
  y += 2;
  doc.text("----------------------------------------------------------", 5, y);

  // ✅ TOTAUX
  y += 6;

  const remise = t.remise || 0;
  const credit = t.credit || 0;
  const totalNet = t.total || (totalBrut - remise);

  doc.text(cleanText(`Total brut : ${formatGnfCurrency(totalBrut)}`), 5, y);
  y += 5;

  if (remise > 0) {
    doc.text(cleanText(`Remise : -${formatGnfCurrency(remise)}`), 5, y);
    y += 5;
  }

  if (t.payment === "credit") {

    const remaining = t.credit || 0;
    const total = t.total || totalBrut;

    const encaisse = total - remaining;

    if (encaisse > 0) {
      doc.text(`Payé : ${formatGnfCurrency(encaisse)}`, 5, y);
      y += 5;
    }

    if (remaining > 0) {
      doc.text(`Reste à payer : ${formatGnfCurrency(remaining)}`, 5, y);
      y += 5;
    }

    // ✅ bonus (si tout payé)
    if (remaining <= 0) {
      doc.text("Credit soldé", 5, y);
      y += 5;
    }
  }


  doc.setFontSize(11);
  doc.text(cleanText(`TOTAL NET : ${formatGnfCurrency(totalNet)}`), 5, y);
  y += 6;
  doc.text(cleanText(`Reçu : ${formatPaymentTender(t.paymentDetails)}`), 5, y);

  // ✅ FOOTER
  y += 8;
  doc.setFontSize(9);
  doc.text("Merci pour votre achat", 40, y, { align: "center" });

  doc.save(`ticket-${t.id}.pdf`);
}



/* LOAD MORE*/
document.getElementById("ticketLoadMore").onclick = () => {
  visibleTicketCount += ticketPerPage;
  renderTickets();
};


/* FILTRES */
document.getElementById("ticketDate").onchange = () => {
  visibleTicketCount = ticketPerPage;
  renderTickets();
};

document.getElementById("ticketPayment").onchange = () => {
  visibleTicketCount = ticketPerPage;
  renderTickets();
};


/************************************************************
 * SEND TICKET WHATSAPP
 ***********************************************************/

async function sendTicketWhatsApp(id) {

  const tickets = await getTickets();
  const t = tickets.find(x => String(x.id) === String(id));

  if (!t) {
    showToast("❌ Ticket introuvable", "error");
    return;
  }

  // ✅ téléphone client
  const phone = t.clientPhone || "";

  if (!phone.trim()) {
    showToast(
      "⚠️ Aucun numéro associé à ce ticket",
      "warning"
    );
    return;
  }

  //const phone = t.clientPhone;

  const store = getStoreInfo();
  const date = new Date(t.date);

  let totalBrut = 0;
  let articles = "";

  // ✅ articles
  (t.items || []).forEach(item => {

    const qty = item.quantity ?? item.qty ?? 0;
    const price = item.price ?? 0;

    const subtotal = qty * price;

    totalBrut += subtotal;

    articles += `
       ${item.name} x ${qty}
       ${item.isWholesale
        ? `Prix gros : ${formatGnfCurrency(item.wholesalePrice)}`
        : `Prix détail : ${formatGnfCurrency(item.detailPrice)}`
      }

     ${qty} x ${formatGnfCurrency(price)} = ${formatGnfCurrency(subtotal)}
`;

  });

  const remise = t.remise || 0;
  const totalNet = t.total || (totalBrut - remise);

  // ✅ base message
  let message =
    `${store.name || "MON SHOP"}

    Tel: ${store.phone || ""}

${store.address || ""}

    --------------------------------

      Ticket #${t.id}

${date.toLocaleDateString()} ${date.toLocaleTimeString()}

${getPaymentLabelPDF(t.payment)}

    --------------------------------

      ${articles}
    --------------------------------

      Total brut: ${formatGnfCurrency(totalBrut)}
`;

  // ✅ remise
  if (remise > 0) {
    message +=
      `Remise: -${formatGnfCurrency(remise)}
`;
  }

  // ✅ crédit
  if (t.payment === "credit") {

    const remaining = t.credit || 0;
    const total = t.total || totalBrut;

    const encaisse = total - remaining;

    if (encaisse > 0) {
      message +=
        `Payé: ${formatGnfCurrency(encaisse)}
`;
    }

    if (remaining > 0) {
      message +=
        `Reste à payer: ${formatGnfCurrency(remaining)}
`;
    }

    if (remaining <= 0) {
      message +=
        `Crédit soldé
      `;
    }
  }

  message +=
    `
    TOTAL: ${formatGnfCurrency(totalNet)}
    Reçu: ${formatPaymentTender(t.paymentDetails)}

Merci pour votre achat`;

  const whatsappUrl =
    `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

  window.open(whatsappUrl, "_blank");
}

//Facture PDF client
async function generateInvoicePDF(id) {

  const { jsPDF } = window.jspdf;

  const doc = new jsPDF("p", "mm", "a4");

  const tickets = await getTickets();

  const t = tickets.find(
    x => String(x.id) === String(id)
  );

  if (!t) {

    showToast("❌ Facture introuvable");

    return;
  }

  const store = getStoreInfo();

  console.log(
    "Facture liée :",
    t.invoiceNumber || "AUCUN NUMÉRO"
  );

  let y = 20;


  // ==================================================
  // EN-TÊTE
  // ==================================================

  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");

  doc.text(
    "FACTURE",
    105,
    y,
    { align: "center" }
  );

  y += 12;

  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");

  doc.text(
    store.name || "MON SHOP",
    15,
    y
  );

  y += 6;

  if (store.phone) {
    doc.text(
      `Téléphone : ${store.phone}`,
      15,
      y
    );

    y += 6;
  }

  if (store.address) {
    doc.text(
      store.address,
      15,
      y
    );

    y += 6;
  }

  doc.text(
    `N° Facture : ${t.invoiceNumber}`,
    130,
    32
  );

  doc.text(
    `Date : ${new Date(t.date)
      .toLocaleDateString("fr-FR")}`,
    130,
    38
  );

  y += 10;

  doc.line(15, y, 195, y);

  // ==================================================
  // CLIENT
  // ==================================================

  y += 12;

  doc.setFont("helvetica", "bold");

  doc.text(
    "Informations client",
    15,
    y
  );

  y += 8;

  doc.setFont("helvetica", "normal");

  doc.text(
    `Nom : ${t.clientName || "Client divers"}`,
    15,
    y
  );

  y += 7;

  doc.text(
    `Téléphone : ${t.clientPhone || "-"}`,
    15,
    y
  );

  y += 10;

  doc.line(15, y, 195, y);

  // ==================================================
  // TABLEAU
  // ==================================================

  y += 12;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);

  doc.text("Désignation", 15, y);
  doc.text("Qté", 113, y, { align: "center" });
  doc.text("P.U (GNF)", 156, y, { align: "right" });
  doc.text("Total (GNF)", 194, y, {
    align: "right"
  });

  y += 4;

  doc.line(15, y, 195, y);

  y += 8;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);

  let totalBrut = 0;

  (t.items || []).forEach(item => {

    const qty =
      Number(item.quantity || 0);

    const price =
      Number(item.price || 0);

    const total =
      qty * price;

    totalBrut += total;

    const itemNameLines = doc.splitTextToSize(cleanText(item.name), 82);
    doc.text(itemNameLines, 15, y);

    doc.text(
      String(qty),
      113,
      y,
      { align: "center" }
    );

    doc.text(
      formatPricePDF(price),
      156,
      y,
      { align: "right" }
    );

    doc.text(
      formatPricePDF(total),
      194,
      y,
      {
        align: "right"
      }
    );

    y += Math.max(8, itemNameLines.length * 5);

  });

  // ==================================================
  // TOTAUX
  // ==================================================

  y += 5;

  doc.line(15, y, 195, y);

  y += 10;

  const remise =
    Number(
      t.totalRemise ||
      t.remise ||
      0
    );

  const totalNet =
    Number(
      t.total ||
      totalBrut
    );

  doc.text(
    `Total brut : ${formatPricePDF(totalBrut)} GNF`,
    120,
    y
  );

  y += 8;

  if (remise > 0) {

    doc.text(
      `Remise : -${formatPricePDF(remise)} GNF`,
      120,
      y
    );

    y += 8;

  }

  doc.setFont("helvetica", "bold");

  doc.text(
    `TOTAL NET : ${formatPricePDF(totalNet)} GNF`,
    120,
    y
  );
  y += 8;
  doc.text(
    `Reçu : ${formatPaymentTenderPDF(t.paymentDetails)}`,
    120,
    y
  );

  doc.setFont("helvetica", "normal");

  y += 10;

  const paymentLabel =
    getPaymentLabelPDF(
      t.payment ||
      t.paymentMethod
    );

  doc.text(
    `Mode de paiement : ${paymentLabel}`,
    120,
    y
  );

  // ==================================================
  // CRÉDIT
  // ==================================================

  if (t.payment === "credit") {

    const remaining = t.credit || 0;
    const total = t.total || totalBrut;

    const encaisse = total - remaining;

    y += 8;

    if (encaisse > 0) {
      doc.text(
        `Payé : ${formatPricePDF(encaisse)} GNF`,
        120,
        y
      );

      y += 8;
    }
    if (remaining > 0) {
      doc.text(
        `Reste à payer : ${formatPricePDF(remaining)} GNF`,
        120,
        y
      );
    }

  }

  // ==================================================
  // SIGNATURES
  // ==================================================

  y += 25;

  doc.line(15, y, 80, y);

  doc.line(130, y, 195, y);

  y += 5;

  doc.text(
    "Signature client",
    20,
    y
  );

  doc.text(
    "Signature vendeur",
    135,
    y
  );

  // ==================================================
  // FOOTER
  // ==================================================

  y += 25;

  doc.text(
    "Merci pour votre confiance",
    105,
    y,
    {
      align: "center"
    }
  );

  doc.save(
    `facture-${t.invoiceNumber}.pdf`
  );

}

//Render mvt de caisse

async function renderCashMovements() {

  // Gestion des périodes
  const fromDate = document.getElementById("cashFromDate")?.value;
  const toDate = document.getElementById("cashToDate")?.value;

  // Magasin courant
  const currentShopId = await getCurrentShopId();

  if (!currentShopId) {
    return [];
  }

  // ==============================
  // VENTES
  // ==============================

  const sales = await db.sales
    .where("shop_id")
    .equals(currentShopId)
    .toArray();

  const filteredSales =
    (!fromDate && !toDate)
      ? sales
      : sales.filter(s =>
        isInPeriod(
          s.date || s.created_at,
          fromDate,
          toDate
        )
      );

  // ==============================
  // MOUVEMENTS DE CAISSE
  // ==============================

  const movements = await db.cashMovements
    .where("shop_id")
    .equals(currentShopId)
    .toArray();

  const filteredMovements =
    (!fromDate && !toDate)
      ? movements
      : movements.filter(m =>
        isInPeriod(
          m.date || m.created_at,
          fromDate,
          toDate
        )
      );

  // ==============================
  // RETOURS CLIENTS
  // ==============================

  const saleReturns = await db.saleReturns
    .where("shop_id")
    .equals(currentShopId)
    .toArray();

  const filteredReturns =
    (!fromDate && !toDate)
      ? saleReturns
      : saleReturns.filter(r =>
        isInPeriod(
          r.created_at,
          fromDate,
          toDate
        )
      );

  // Remboursements clients
  const remboursementsClients = filteredReturns
    .filter(r => r.return_type === "refund")
    .reduce(
      (sum, r) =>
        sum + Number(r.total_amount || 0),
      0
    );

  // ==============================
  // VENTES PAYÉES (cash/mobile)
  // ==============================

  const ventesPayees = filteredSales
    .filter(s =>
      s.payment?.status === "PAYÉ" &&
      s.payment?.type !== "credit"
    )
    .reduce(
      (sum, s) => sum + Number(s.total || 0),
      0
    );

  // ==============================
  // PAIEMENTS DE CRÉDITS
  // ==============================

  const paiementsCredits = sales
    .filter(s => s.payment?.type === "credit")
    .reduce((sum, sale) => {

      const payments =
        sale.payment?.payments || [];

      const totalPaiements = payments
        .filter(payment =>
          isInPeriod(
            payment.date,
            fromDate,
            toDate
          )
        )
        .reduce(
          (pSum, payment) =>
            pSum + Number(payment.amount || 0),
          0
        );

      return sum + totalPaiements;

    }, 0);

  // ==============================
  // ENTRÉES MANUELLES
  // ==============================

  const entreesCaisse = filteredMovements
    .filter(m => m.type === "income")
    .reduce(
      (sum, m) =>
        sum + Number(m.amount || 0),
      0
    );

  // ==============================
  // DÉCAISSEMENTS
  // ==============================

  const sortiesManuelles = filteredMovements
    .filter(m => m.type === "expense")
    .reduce(
      (sum, m) =>
        sum + Number(m.amount || 0),
      0
    );

  const decaissements =
    sortiesManuelles +
    remboursementsClients;

  // ==============================
  // TOTAUX
  // ==============================

  const encaissements =
    ventesPayees +
    paiementsCredits +
    entreesCaisse;

  const solde =
    encaissements -
    decaissements;

  // ==============================
  // AFFICHAGE
  // ==============================

  document.getElementById("cashIncome").textContent =
    `${formatGnfCurrency(encaissements)}`;

  document.getElementById("cashExpense").textContent =
    `${formatGnfCurrency(decaissements)}`;

  document.getElementById("cashBalance").textContent =
    `${formatGnfCurrency(solde)}`;

  // ==============================
  // Les cartes
  // ==============================

  const tableContainer =
    document.getElementById("cashMovementsTable");

  // Afficher les détails uniquement si les 2 dates sont renseignées

  if (fromDate && toDate && fromDate > toDate) {

    tableContainer.innerHTML = `
        <div class="empty-state">
            La date "Du" doit être antérieure à la date "Au".
        </div>
    `;

    return;
  }
  if (!fromDate || !toDate) {

    tableContainer.innerHTML = `
        <div class="empty-state">
            Sélectionnez une période pour afficher le détail des mouvements.
        </div>
    `;

    return;
  }
  // ==============================
  // PRÉPARATION DES CARTES
  // ==============================

  // Récupérer le type sélectionné
  const typeFilter =
    document.getElementById("cashTypeFilter")?.value || "";

  // Préparer les mouvements de la période
  // ==============================
  // PRÉPARATION DES DÉTAILS CAISSE
  // ==============================

  // 1. Mouvements manuels existants
  const manualMovements = [...filteredMovements];

  // 2. Ventes comptant et Mobile Money
  const salesMovements = filteredSales
    .filter(s =>
      s.payment?.status === "PAYÉ" &&
      ["cash", "mobile"].includes(s.payment?.type)
    )
    .map(s => ({

      id: s.id,

      type: "income",

      category:
        s.payment?.type === "cash"
          ? "Vente comptant"
          : "Vente Mobile Money",

      amount: Number(s.total || 0),
      currency: s.payment?.currency || "GNF",
      currency_amount:
        s.payment?.currencyAmount ?? Number(s.total || 0),
      exchange_rate: s.payment?.exchangeRate || 1,

      payment_method: s.payment?.type,

      invoice_number: s.invoiceNumber,

      comment: s.invoiceNumber || "",

      created_by: s.user || "Inconnu",

      created_at: s.date || s.created_at,

      source: "sale"

    }));

  // ==============================
  // PAIEMENTS DE CRÉDIT
  // ==============================

  const creditMovements = sales
    .filter(s => s.payment?.type === "credit")
    .flatMap(sale => {

      const payments = sale.payment?.payments || [];

      return payments
        .filter(p =>
          p.date &&
          isInPeriod(
            p.date,
            fromDate,
            toDate
          )
        )
        .map((p, index) => ({
          id: `${sale.id}-payment-${index}`,
          type: "income",
          category: "Paiement crédit",
          amount: Number(p.amount || 0),
          currency: p.currency || "GNF",
          currency_amount:
            p.currencyAmount ?? Number(p.amount || 0),
          exchange_rate: p.exchangeRate || 1,
          // Mode de paiement réel
          payment_method:
            p.paymentMethod ||
            p.payment_method ||
            "",
          invoice_number: sale.invoiceNumber,
          comment:
            `Facture ${sale.invoiceNumber || "-"}`,
          created_by: p.created_by || "Inconnu",
          created_at: p.date,
          // Informations du chèque
          bank_name: p.bankName || "",
          cheque_number: p.chequeNumber || "",
          cheque_date: p.chequeDate || "",
          source: "credit_payment"

        }));

    });

  // ==============================
  // RETOURS CLIENTS
  // ==============================

  const returnMovements = filteredReturns
    .filter(r => r.return_type === "refund")
    .map(r => ({
      id: r.id,
      type: "expense",
      category: "Remboursement client",
      amount: Number(r.total_amount || 0),
      payment_method: "",
      comment:
        `Retour : ${r.product_name || "Produit inconnu"}` +
        (r.invoice_number ? ` | Facture : ${r.invoice_number}` : ""),
      created_by: r.created_by || "Inconnu",
      created_at: r.created_at,
      source: "sale_return"

    }));
  // ==============================
  // FUSION DES MOUVEMENTS
  // ==============================

  let displayedMovements = [
    ...manualMovements,
    ...salesMovements,
    ...creditMovements,
    ...returnMovements
  ];

  // Appliquer le filtre par type
  if (typeFilter) {

    displayedMovements = displayedMovements.filter(
      m => m.type === typeFilter
    );

  }

  // Trier du plus récent au plus ancien
  displayedMovements.sort((a, b) =>
    new Date(b.created_at || b.date) -
    new Date(a.created_at || a.date)
  );

  // Nombre total de mouvements
  const totalMovements = displayedMovements.length;

  // Limiter les mouvements visibles
  const visibleMovements =
    displayedMovements.slice(0, cashVisibleCount);

  // Vérification
  //console.log("Type sélectionné :", typeFilter);

  //console.log("Mouvements à afficher :", displayedMovements);

  // ==============================
  // AFFICHAGE DES CARTES
  // ==============================

  if (displayedMovements.length === 0) {

    tableContainer.textContent =
      "Aucun mouvement trouvé pour cette période.";

    return;
  }

  const typeLabels = {
    income: "🟢 Entrée",
    expense: "🔴 Sortie",
    transfer: "🔵 Transfert"
  };

  const paymentLabels = {
    cash: "Espèces",
    mobile: "Mobile Money",
    check: "Chèque"
  };

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  // ==============================
  // CARTES GROUPÉES PAR MOIS / JOUR
  // ==============================

  let currentMonth = "";
  let currentDay = "";

  let cardsHTML = "";

  visibleMovements.forEach(m => {

    const date = new Date(m.created_at || m.date);

    if (Number.isNaN(date.getTime())) {
      return;
    }

    // ==============================
    // FORMATAGE DES DATES
    // ==============================

    const monthKey =
      `${date.getFullYear()}-${date.getMonth()}`;

    const dayKey =
      `${monthKey}-${date.getDate()}`;

    const monthLabel = date
      .toLocaleDateString("fr-FR", {
        month: "long",
        year: "numeric"
      })
      .toUpperCase();

    const dayLabel = date
      .toLocaleDateString("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long"
      });

    const hourLabel = date
      .toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });

    // ==============================
    // EN-TÊTE DU MOIS
    // ==============================

    if (monthKey !== currentMonth) {

      cardsHTML += `
            <div class="cash-month-title">
                ${monthLabel}
            </div>
        `;

      currentMonth = monthKey;
      currentDay = "";
    }

    // ==============================
    // EN-TÊTE DU JOUR
    // ==============================

    if (dayKey !== currentDay) {

      cardsHTML += `
            <div class="cash-day-title">
                ${dayLabel}
            </div>
        `;

      currentDay = dayKey;
    }

    // ==============================
    // TYPE ET MONTANT
    // ==============================

    const sign =
      m.type === "income" ? "+" :
        m.type === "expense" ? "-" : "";

    const typeLabel =
      typeLabels[m.type] || escapeHTML(m.type);

    const paymentLabel =
      paymentLabels[m.payment_method] ||
      escapeHTML(m.payment_method || "-");

    // ==============================
    // CARTE DU MOUVEMENT
    // ==============================

    cardsHTML += `
        <div class="cash-movement-card">

            <div class="cash-movement-info">

                <strong>
                    ${typeLabel} -
                    ${escapeHTML(m.category)}
                </strong>

                <small>
                    📅 ${date.toLocaleDateString("fr-FR")}
                </small>

                <small>
                    💳 ${paymentLabel}
                </small>
                ${m.payment_method === "check" ? `
    ${m.bank_name ? `
        <small>
            🏦 Banque : ${escapeHTML(m.bank_name)}
        </small>
    ` : ""}

    ${m.cheque_number ? `
        <small>
            🧾 N° chèque : ${escapeHTML(m.cheque_number)}
        </small>
    ` : ""}

    ${m.cheque_date ? `
        <small>
            📅 Date chèque : ${escapeHTML(m.cheque_date)}
        </small>
    ` : ""}
` : ""}

                <small>
                    👤 ${escapeHTML(m.created_by || "Inconnu")}
                </small>

                ${m.currency && m.currency !== "GNF" && m.currency_amount != null && Number.isFinite(Number(m.currency_amount)) ? `
                    <small>
                        💱 Montant en devise : ${escapeHTML(formatCurrencyAmount(Number(m.currency_amount), m.currency))}
                    </small>
                ` : ""}

                ${m.comment ? `
                    <small>
                        💬 ${escapeHTML(m.comment)}
                    </small>
                ` : ""}

            </div>

            <div class="cash-movement-right">

                <span class="cash-movement-time">
                    ${hourLabel}
                </span>

                <div class="cash-movement-amount ${escapeHTML(m.type)}">
                    ${sign}${formatGnfCurrency(Number(m.amount) || 0)}
                </div>

            </div>

        </div>
    `;
  });

  // Injecter les cartes
  tableContainer.innerHTML = cardsHTML;

  // ==============================
  // BOUTON AFFICHER PLUS
  // ==============================

  if (cashVisibleCount < totalMovements) {

    const remaining =
      totalMovements - cashVisibleCount;

    tableContainer.insertAdjacentHTML(
      "beforeend",
      `
        <div class="cash-load-more">
            <button
                type="button"
                id="cashLoadMoreBtn"
                class="btn-primary"
            >
                Afficher plus (${remaining} restants)
            </button>
        </div>
        `
    );

    document.getElementById("cashLoadMoreBtn")
      .addEventListener("click", () => {

        cashVisibleCount += 5;

        renderCashMovements();

      });

  }

}

// ==============================
// FILTRES DE CAISSE
// ==============================

const cashFromDate =
  document.getElementById("cashFromDate");

const cashToDate =
  document.getElementById("cashToDate");

const cashTypeFilter =
  document.getElementById("cashTypeFilter");


// ==============================
// GESTION DES FILTRES
// ==============================

function handleCashDateFilter() {

  cashVisibleCount = 5;

  const fromDate = cashFromDate?.value;
  const toDate = cashToDate?.value;

  // Retour au cumul global
  if (!fromDate && !toDate) {
    renderCashMovements();
    return;
  }

  // Attendre les deux dates
  if (!fromDate || !toDate) {
    return;
  }

  renderCashMovements();
}


// ==============================
// ÉVÉNEMENTS DES FILTRES
// ==============================

// Date de début
cashFromDate?.addEventListener(
  "input",
  handleCashDateFilter
);

// Date de fin
cashToDate?.addEventListener(
  "input",
  handleCashDateFilter
);

// Type de mouvement
cashTypeFilter?.addEventListener(
  "change",
  handleCashDateFilter
);

//Function Modal mouvement de caisse manuel

// Ouvrir le modal
function showCashMovementModal() {

  const modal =
    document.getElementById("cashMovementModal");

  if (!modal) return;

  document.getElementById("cashMovementForm").reset();
  initializeCashMovementCurrency();

  modal.style.display = "flex";
}

function initializeCashMovementCurrency() {

  const currencySelect =
    document.getElementById("cashMovementCurrency");

  if (!currencySelect) return;

  for (const currency of ["EUR", "USD"]) {

    const option =
      currencySelect.querySelector(`option[value="${currency}"]`);

    if (!option) continue;

    option.disabled = !getCurrencyRate(currency);
    option.title = option.disabled
      ? "Configurez le taux dans les paramètres de la boutique."
      : "";

  }

  const selectedCurrency =
    localStorage.getItem("cashMovementCurrency") || "GNF";

  currencySelect.value =
    getCurrencyRate(selectedCurrency)
      ? selectedCurrency
      : "GNF";

  onCashMovementCurrencyChange();

}

function onCashMovementCurrencyChange() {

  const currencySelect =
    document.getElementById("cashMovementCurrency");

  const amountInput =
    document.getElementById("cashMovementAmount");

  const hint =
    document.getElementById("cashMovementCurrencyHint");

  const currency = currencySelect?.value || "GNF";
  const exchangeRate = getCurrencyRate(currency);

  if (!exchangeRate) {

    currencySelect.value = "GNF";
    showToast("Configurez le taux de cette devise dans les paramètres.", "warning");
    onCashMovementCurrencyChange();
    return;

  }

  localStorage.setItem("cashMovementCurrency", currency);

  if (amountInput) {
    amountInput.step = currency === "GNF" ? "1" : "0.01";
    amountInput.min = currency === "GNF" ? "1" : "0.01";
    amountInput.placeholder = currency === "GNF" ? "Ex : 50000" : "Ex : 50.00";
  }

  if (hint) {
    hint.textContent = currency === "GNF"
      ? "Le montant sera comptabilisé en GNF."
      : `Taux appliqué : 1 ${getCurrencySymbol(currency)} = ${formatGnfCurrency(exchangeRate)}. Le solde sera comptabilisé en GNF.`;
  }

}


// Fermer le modal
function closeCashMovementModal() {

  const modal =
    document.getElementById("cashMovementModal");

  if (!modal) return;

  modal.style.display = "none";
}

//Catégories dynamiques
function updateCashMovementCategories() {

  const type =
    document.getElementById("cashMovementType").value;

  const categorySelect =
    document.getElementById("cashMovementCategory");

  const categories = {

    income: [
      "Dépôt en caisse",
      "Transfert banque vers caisse",
      "Apport de fonds",
      "Remboursement fournisseur",
      "Autre entrée"
    ],

    expense: [
      "Achat de marchandises",
      "Achat de fournitures",
      "Frais de transport",
      "Frais de livraison",
      "Loyer",
      "Électricité",
      "Eau",
      "Salaire",
      "Frais bancaires",
      "Transfert caisse vers banque",
      "Retrait personnel",
      "Autre sortie"
    ]

  };

  // Réinitialiser les catégories
  categorySelect.innerHTML =
    '<option value="">Sélectionner une catégorie</option>';

  // Ajouter les catégories correspondant au type
  (categories[type] || []).forEach(category => {

    const option = document.createElement("option");

    option.value = category;
    option.textContent = category;

    categorySelect.appendChild(option);

  });

}

document.getElementById("cashMovementType")
  ?.addEventListener(
    "change",
    updateCashMovementCategories
  );

//Chargement formulaire modal mouvement caisse 

document.getElementById("cashMovementForm")
  ?.addEventListener("submit", async function (event) {

    event.preventDefault();

    const submitBtn =
      this.querySelector('button[type="submit"]');

    if (submitBtn.disabled) return;

    const type =
      document.getElementById("cashMovementType").value;

    const category =
      document.getElementById("cashMovementCategory").value.trim();

    const amount =
      Number(document.getElementById("cashMovementAmount").value);

    const currency =
      document.getElementById("cashMovementCurrency").value || "GNF";

    const exchangeRate =
      getCurrencyRate(currency);

    const amountGnf =
      convertCurrencyToGnf(amount, currency);

    const paymentMethod =
      document.getElementById("cashMovementPaymentMethod").value;

    const comment =
      document.getElementById("cashMovementComment").value.trim();

    submitBtn.disabled = true;
    submitBtn.textContent = "⏳ Enregistrement...";

    try {

      if (
        !exchangeRate ||
        amountGnf === null ||
        !Number.isFinite(amountGnf) ||
        amountGnf <= 0
      ) {
        throw new Error("Montant ou taux de conversion invalide");
      }

      await addCashMovement({

        type,
        category,
        amount: amountGnf,
        currency,
        currencyAmount: amount,
        exchangeRate,
        paymentMethod,
        comment

      });

      showToast("✅ Mouvement enregistré avec succès");

      closeCashMovementModal();

      this.reset();

    } catch (error) {

      console.error("❌ Erreur mouvement caisse :", error);

      showToast(
        "❌ " + (error.message || "Erreur d'enregistrement")
      );

    } finally {

      submitBtn.disabled = false;
      submitBtn.textContent = "✅ Enregistrer";

    }

  });