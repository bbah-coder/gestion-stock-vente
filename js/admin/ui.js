/************************************************************
 * 🎨 UI / RENDER
 ************************************************************/
/*VARIABLE MAGASIN*/
let currentShopId = null;

function updateUserInfo() {

  const role = localStorage.getItem("userRole");
  const label = document.getElementById("userInfo");

  if (!label) return;

  if (role === "admin") {
    label.innerText = "👑 Admin";
    label.style.color = "#2c3e50";
  } else {
    label.innerText = "🛒 Vendeur";
    label.style.color = "#27ae60";
  }
}

/************************************************************
 * FUNCTION : GESTION VUE USER
 ************************************************************/
function updateUserUI() {

  const username = localStorage.getItem("username");
  const role = localStorage.getItem("userRole");

  // ✅ HEADER
  const userEl = document.getElementById("userInfo");

  if (userEl) {

    if (role === "admin") {
      userEl.innerText = "👑 Admin";
    } else if (role === "vendeur") {
      userEl.innerText = "🛒 Vendeur";
    } else if (username) {
      userEl.innerText = `👤 ${username}`;
    } else {
      userEl.innerText = "👤 Utilisateur";
    }
  }
  //✅ AFFICHER LE MENU MAGASIN UNIQUEMENT POUR LE SUPER-ADMIN
  const display = isSuperAdmin() ? "block" : "none";
  document.querySelectorAll(".btnManageShops").forEach(btn => btn.style.display = display);

  // ✅ FOOTER USER
  const footerUser = document.getElementById("footerUser");

  if (footerUser) {
    footerUser.innerText = username || "Utilisateur";
  }

  // ✅ FOOTER DATE
  const footerDate = document.getElementById("footerDate");

  if (footerDate) {
    footerDate.innerText = formatDateFR(new Date());
  }

  // ✅ FOOTER YEAR
  const yearEl = document.getElementById("year");

  if (yearEl) {
    yearEl.innerText = new Date().getFullYear();
  }
}

/************************************************************
 * FUNCTION : Changement utilisateur
 ************************************************************/
async function switchUser() {

  if (!confirm("Voulez-vous changer de compte ?")) return;

  // Récupérer la session actuelle
  const sessionId =
    localStorage.getItem("activeSessionId");

  // ==============================
  // 1. LIBÉRER LA SESSION SUPABASE
  // ==============================

  if (sessionId) {

    try {

      const { data, error } =
        await supabaseClient.rpc(
          "end_user_session",
          {
            p_session_id: sessionId
          }
        );

      if (error || data !== true) {

        console.error(
          "Erreur libération session :",
          error
        );

        alert(
          "Impossible de libérer la session. " +
          "Vérifiez votre connexion Internet."
        );

        return;
      }

      console.log("✅ Session libérée dans Supabase");

    } catch (err) {

      console.error(
        "Erreur changement de compte :",
        err
      );

      alert(
        "Impossible de contacter Supabase. " +
        "Veuillez réessayer."
      );

      return;
    }
  }

  // ==============================
  // 2. DÉCONNEXION SUPABASE AUTH
  // ==============================

  const { error: signOutError } =
    await supabaseClient.auth.signOut({
      scope: "local"
    });

  if (signOutError) {
    console.error(
      "Erreur déconnexion Supabase :",
      signOutError
    );

    alert("Impossible de terminer la déconnexion.");
    return;
  }

  // ==============================
  // 3. NETTOYAGE SESSION LOCALE
  // ==============================

  localStorage.removeItem("isLoggedIn");
  localStorage.removeItem("activeSessionId");
  localStorage.removeItem("userId");
  localStorage.removeItem("username");
  localStorage.removeItem("userRole");
  localStorage.removeItem("currentProfile");
  localStorage.removeItem("lastActivity");
  localStorage.removeItem("lastBackgroundTime");

  sessionStorage.clear();

  // Ne pas supprimer IndexedDB :
  // conserver les opérations non synchronisées.

  // ==============================
  // 4. REDIRECTION
  // ==============================

  window.location.href = "login.html";
}

/************************************************************
 * FUNCTION : Section menu paramétre
 ************************************************************/
function updateUI() {

  const btn = document.getElementById("btnSettings");

  if (!btn) return;

  if (isLoggedIn) {
    btn.style.display = "inline-block"; // ✅ visible
  } else {
    btn.style.display = "none"; // ❌ caché
  }
}

/************************************************************
 * FUNCTION : Date pour l'export du PDF (Synthése vente jounaliére)
 ************************************************************/
function initPDFDate() {

  const pdfInput = document.getElementById("pdfDate");

  if (!pdfInput) return;

  // ✅ ne pas écraser si déjà rempli
  if (pdfInput.value) return;

  // ✅ date du jour fiable
  const today = new Date();
  const formatted = today.toISOString().split("T")[0];

  pdfInput.value = formatted;

}

/************************************************************
 * SECTION RENDER PRODUCT
 ***********************************************************/

function render() {

  hideAllSections();

  // ✅ Réaffichage
  document.getElementById("searchContainer").style.display = "block";
  document.getElementById("pdfContainer").style.display = "flex";

  document.getElementById("tableCard").style.display = "block";
  document.getElementById("historyCard").style.display = "none";

  document.getElementById("filterCategoryAdmin").style.display = "inline-block";
  document.getElementById("pagination").style.display = "flex";

  document.getElementById("archivedHeader").style.display = "none";

  // ✅ Catégorie sélectionnée
  const selectedCategory =
    document.getElementById("filterCategoryAdmin")?.value || "all";

  // ✅ Recherche desktop + mobile
  const search = (
    document.getElementById("searchInput")?.value?.trim() ||
    document.getElementById("searchInputAdmin")?.value?.trim() ||
    ""
  ).toLowerCase();

  // ✅ Filtre produits
  const filtered = products.filter(p => {

    const name = (p.name || "").toLowerCase();
    const price = String(p.price || 0);
    const stock = String(p.stock || 0);

    const matchSearch =
      name.includes(search) ||
      price.includes(search) ||
      stock.includes(search);

    const matchCategory =
      selectedCategory === "all" ||
      (p.category || "Autre") === selectedCategory;

    return (
      matchSearch &&
      matchCategory &&
      !p.isArchived
    );

  });

  // ✅ TRI PROMOS + STOCK FAIBLE
  filtered.sort((a, b) => {

    const aPromo =
      (Number(a.promo) || 0) > 0;

    const bPromo =
      (Number(b.promo) || 0) > 0;

    // 1. Promotions en premier
    if (aPromo !== bPromo) {
      return bPromo - aPromo;
    }

    // 2. Pourcentage promo décroissant
    if (aPromo && bPromo) {
      return (b.promo || 0) - (a.promo || 0);
    }

    const aLow =
      (a.stock || 0) <= LOW_STOCK_THRESHOLD;

    const bLow =
      (b.stock || 0) <= LOW_STOCK_THRESHOLD;

    // 3. Stock faible prioritaire
    if (aLow !== bLow) {
      return bLow - aLow;
    }

    // 4. Du plus critique au moins critique
    if (aLow && bLow) {
      return (a.stock || 0) - (b.stock || 0);
    }

    // 5. Reste trié par stock croissant
    return (a.stock || 0) - (b.stock || 0);

  });

  // ✅ Pagination
  const totalPages =
    Math.max(
      1,
      Math.ceil(filtered.length / itemsPerPage)
    );

  if (currentPage > totalPages) {
    currentPage = totalPages;
  }

  /*const start =
    (currentPage - 1) * itemsPerPage;

  const paginated =
    filtered.slice(
      start,
      start + itemsPerPage
    );*/
  const displayedProducts =
    filtered.slice(0, visibleProducts);

  // ✅ Toujours afficher la vue cartes
  document.getElementById("tableStock").style.display = "none";
  document.getElementById("mobileList").style.display = "block";

  // ✅ Aucun résultat
  if (displayedProducts.length === 0) {
    /*if (paginated.length === 0) {*/

    document.getElementById("mobileList").innerHTML = `
      <div style="
        text-align:center;
        padding:20px;
      ">
        Aucun produit trouvé 🔍
      </div>
    `;

    renderPagination(0);

    return;
  }

  // ✅ Affichage cartes
  //renderCards(paginated);
  renderCards(displayedProducts);

  // ✅ Pagination
  //renderPagination(filtered.length);
  renderLoadMore(filtered.length);


  // ✅ Catégories
  populateCategories();

}

/************************************************************
 * SECTION USER ET INFO MAGASIN
 ***********************************************************/

/************************************************************
 * FUNCTION : Affiche la vue formulaire de création user compte
 ************************************************************/
async function showRegister() {
  //CACHER LES AUTRES SECTIONS
  hideAllSectionsForms();
  document.getElementById("importSection").style.display = "none";

  document.getElementById("registerForm").style.display = "block";
  document.getElementById("formRegister").style.display = "block";
  document.getElementById("pdfContainer").style.display = "block";
  document.getElementById("formSection").style.display = "none";
  document.getElementById("costSection").style.display = "none";

  //CHARGER LES MAGASIN
  await populateShopsSelect();
}

/************************************************************
 * FUNCTION : CACHE LE FORMULAIRE DE CREATION DE USER COMPTE
 ************************************************************/
function hideRegister() {

  document.getElementById("registerForm").style.display = "none";
  document.getElementById("formRegister").style.display = "none";
}

function isStrongAccountPassword(password) {
  return password.length >= 12 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password);
}


/************************************************************
 * FUNCTION : Création user
 ************************************************************/
async function createAccount() {

  if (!navigator.onLine) {
    showToast("📴 la création d'un compte nécessite une connexion Internet");

    return;
  }
  const usernameEl = document.getElementById("newUsername");
  const passwordEl = document.getElementById("newPassword");
  const roleEl = document.getElementById("role");
  // const shopEl = document.getElementById("userShop");

  const username = usernameEl.value.trim();
  const password = passwordEl.value;
  const role = roleEl.value;

  let shopId = null;

  // ✅ Un admin normal hérite de son magasin
  if (!isSuperAdmin()) {

    const currentShop = getCurrentShop();

    shopId = currentShop?.id || null;
  }

  // ✅ Un admin doit avoir un magasin
  if (
    !isSuperAdmin() &&
    !shopId
  ) {

    showToast("⚠️ Aucun magasin associé à votre compte");

    return;
  }
  // Vérifier la limite de l'abonnement
  if (!isSuperAdmin()) {
    const canCreate =
      await canCreateMoreUsers(
        shopId
      );
    if (!canCreate) {
      showToast("⛔ Limite d'utilisateurs atteinte pour votre abonnement");
      return;
    }
  }

  // ✅ validations
  if (!username || !password) {
    showToast("⚠️ Remplir tous les champs");
    return;
  }

  if (!isStrongAccountPassword(password)) {
    showToast(
      "❌ Le mot de passe doit contenir au moins 12 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial."
    );
    passwordEl.focus();
    return;
  }

  if (username.includes(" ")) {
    showToast("❌ Nom utilisateur invalide");
    return;
  }

  const email = toEmail(username);

  try {

    // ✅ 1. Création Auth Supabase
    const { error } = await supabaseClient.auth.signUp({
      email,
      password
    });

    if (error) {
      showToast("❌ " + error.message);
      return;
    }

    //console.log("✅ User créé Supabase :", email);

    // ✅ 2. Récupération user connecté
    const { data: userData } = await supabaseClient.auth.getUser();

    const userId = userData?.user?.id;

    if (!userId) {
      showToast("❌ Impossible de récupérer userId");
      return;
    }

    console.log("✅ USER ID :", userId);

    // ✅ 3. Création profil
    const { data: profileData, error: profileError } =
      await supabaseClient
        .from("profiles")
        .insert([
          {
            id: userId,
            username,
            role,
            active: true,
            shop_id: shopId
          }
        ])
        .select();

    //console.log("PROFILE INSERT DATA :", profileData);
    //console.log("PROFILE INSERT ERROR :", profileError);

    if (profileError) {
      console.error(profileError);

      showToast("❌ Erreur création profil");

      return;
    }

    // ✅ 4. Cache local
    let users = JSON.parse(
      localStorage.getItem("users") || "[]"
    );

    users.push({
      id: userId,
      username,
      password: btoa(password),
      role,
      active: true,
      shop_id: shopId || null
    });

    localStorage.setItem("users", JSON.stringify(users));

    // ✅ Réinitialisation formulaire
    usernameEl.value = "";
    passwordEl.value = "";

    showToast("✅ Compte créé avec succès", "success");

    hideRegister();

    // ✅ Rafraîchir la liste
    if (typeof renderUsers === "function") {
      await renderUsers();
    }

  } catch (err) {

    console.error(err);

    showToast("❌ Erreur réseau", "error");
  }
}

/***********************************************************************
 * FUNCTION : Vérifie si le magasin peut encore créer des utilisateurs
 ***********************************************************************/
async function canCreateMoreUsers(shopId) {

  if (!shopId) {
    return false;
  }
  // Récupérer les informations du magasin
  const { data: shop, error: shopError } =
    await supabaseClient
      .from("shops")
      .select("max_users")
      .eq("id", shopId)
      .single();

  if (shopError || !shop) {
    console.error(shopError);
    return false;
  }
  // Compter les utilisateurs du magasin
  const { count, error: countError } =
    await supabaseClient
      .from("profiles")
      .select(
        "*",
        { count: "exact", head: true }
      )
      .eq("shop_id", shopId);

  if (countError) {
    console.error(countError);
    return false;
  }
  return count < shop.max_users;

}

/************************************************************
 * FUNCTION : La vue liste des users
 ************************************************************/
function displayUsers(users) {

  const container = document.getElementById("usersList");

  container.innerHTML = "";

  users.forEach(user => {

    const div = document.createElement("div");
    div.className = "user-item";

    div.innerHTML = `
      <div>
        <strong>${user.username}</strong>
        <small>(${user.role})</small>

       ${isSuperAdmin()
        ? `<br><small>🏪 ${user.shops?.name || "Aucun magasin"}</small>
           <br><small style="color:#2563eb;">👥 ${user.users_count || 0}/${user.max_users || 0}utilisateurs</small>`
        : ""
      }
    </div>

      <div class="actions">
        <button onclick="toggleUser('${user.id}')">
          ${user.active ? "✅" : "⛔"}
        </button>

        <button onclick="deleteUser('${user.id}')">
          🗑
        </button>
      </div>
    `;

    container.appendChild(div);
  });
}


/************************************************************
 * FUNCTION : La liste des users
 ************************************************************/
async function renderUsers() {

  //console.log("✅ renderUsers appelé");

  const container = document.getElementById("usersList");

  container.innerHTML = "";
  await renderPasswordResetRequests();

  // ✅ OFFLINE
  if (!navigator.onLine) {

    const currentShop = getCurrentShop();

    let users = await db.profiles.toArray();

    if (
      !isSuperAdmin() &&
      currentShop
    ) {

      users =
        users.filter(
          user =>
            user.shop_id === currentShop.id &&
            user.role !== "super_admin"
        );

    }

    displayUsers(users);

    return;

  }

  // ✅ ONLINE
  const currentShop = getCurrentShop();

  let query =
    supabaseClient
      .from("profiles")
      .select(`
                *,
                shops(name, max_users, subscription_plan)
            `);

  if (!isSuperAdmin()) {

    query = query
      .eq("shop_id", currentShop.id)
      .neq("role", "super_admin");

  }

  const {
    data: users,
    error
  } = await query;

  if (error) {

    console.error(error);

    return;

  }

  for (const user of users || []) {

    if (!user.shop_id) continue;

    const usage = await getShopUserUsage(user.shop_id);

    user.users_count = usage.currentUsers;

    user.max_users = usage.maxUsers;

    // ✅ Mise à jour IndexedDB
    await db.profiles.put(user);

  }

  displayUsers(users);

}

async function renderPasswordResetRequests() {
  const container =
    document.getElementById("passwordResetRequests");

  if (!container) return;

  container.innerHTML = "";

  if (!isSuperAdmin()) {
    return;
  }

  const { data: requests, error } = await supabaseClient
    .from("password_reset_requests")
    .select("id, user_id, shop_id, username, phone, status, requested_at")
    .eq("status", "pending")
    .order("requested_at", { ascending: false });

  if (error) {
    console.error(error);
    container.innerHTML =
      '<small style="color:#dc2626;">Impossible de charger les demandes.</small>';
    return;
  }

  if (!requests?.length) {
    container.innerHTML =
      "<h4>🔑 Demandes d'initialisation</h4>" +
      "<small>Aucune demande en attente.</small>";
    return;
  }

  const shopIds = [
    ...new Set(requests.map((request) => request.shop_id).filter(Boolean))
  ];
  let shopsById = {};

  if (shopIds.length) {
    const { data: shops, error: shopsError } = await supabaseClient
      .from("shops")
      .select("id, name, phone")
      .in("id", shopIds);

    if (shopsError) {
      console.error(shopsError);
    } else {
      shopsById = Object.fromEntries(
        (shops || []).map((shop) => [shop.id, shop])
      );
    }
  }

  container.innerHTML =
    "<h4>🔑 Demandes d'initialisation</h4>";

  requests.forEach((request) => {
    const div = document.createElement("div");
    div.className = "user-item";

    const requestedAt = request.requested_at
      ? new Date(request.requested_at).toLocaleString()
      : "";

    const details = document.createElement("div");
    const username = document.createElement("strong");
    const shop = shopsById[request.shop_id];
    const shopName = shop?.name || "Magasin inconnu";
    const shopPhone = shop?.phone || request.phone || "Téléphone inconnu";
    const date = document.createElement("small");
    username.textContent = request.username;
    date.textContent =
      `En attente depuis le ${requestedAt}` +
      `\n🏪 ${shopName} — 📞 ${shopPhone}`;
    details.append(username, document.createElement("br"), date);
    date.style.whiteSpace = "pre-line";

    const actions = document.createElement("div");
    actions.className = "user-actions";
    const activateButton = document.createElement("button");
    activateButton.className = "btn primary small";
    activateButton.textContent = "Activer";
    activateButton.onclick = () =>
      activatePasswordResetUser(request.user_id);
    const cancelButton = document.createElement("button");
    cancelButton.className = "btn danger small";
    cancelButton.textContent = "Annuler";
    cancelButton.onclick = () =>
      cancelPasswordResetRequest(request.id);
    actions.append(activateButton, cancelButton);

    div.append(details, actions);

    container.appendChild(div);
  });
}

async function cancelPasswordResetRequest(requestId) {
  if (!confirm("Annuler cette demande d'initialisation ?")) {
    return;
  }

  const { error } = await supabaseClient
    .from("password_reset_requests")
    .update({
      status: "rejected",
      reviewed_at: new Date().toISOString(),
      reviewed_by: (await supabaseClient.auth.getUser()).data.user?.id
    })
    .eq("id", requestId)
    .eq("status", "pending");

  if (error) {
    console.error(error);
    showToast("❌ Impossible d'annuler la demande");
    return;
  }

  showToast("✅ Demande annulée");
  await renderUsers();
}

async function activatePasswordResetUser(userId) {
  const { error } =
    await supabaseClient.functions.invoke(
      "password-reset-activate",
      {
        body: {
          userId
        }
      }
    );

  if (error) {
    console.error(error);
    showToast("❌ Erreur lors de l'activation");
    return;
  }

  showToast("✅ Mot de passe appliqué et compte activé");
  await renderUsers();
}


/************************************************************
 * FUNCTION : Activer/Desactiver un user
 ************************************************************/
async function toggleUser(userId) {

  console.log("✅ toggleUser appelé avec:", userId);

  const currentShop = getCurrentShop();

  if (!isSuperAdmin() && !currentShop?.id) {

    showToast("❌ Magasin introuvable");

    return;
  }

  const currentUserId = localStorage.getItem("userId");

  // ✅ Empêcher l'auto-désactivation
  if (currentUserId === userId) {

    showToast("⚠️ Impossible de désactiver votre propre compte");

    return;
  }

  let fetchQuery = supabaseClient
    .from("profiles")
    .select("id, username, role, active")
    .eq("id", userId);

  if (!isSuperAdmin()) {

    fetchQuery = fetchQuery.eq(
      "shop_id",
      currentShop.id
    );
  }

  const {
    data: profile,
    error: fetchError
  } = await fetchQuery.single();

  if (fetchError) {
    console.error(fetchError);
    return;
  }

  if (!profile) {
    showToast("❌ Utilisateur introuvable");
    return;
  }

  // ✅ Seul le super-admin peut gérer les super-admin
  if (
    profile.role === "super_admin" &&
    !isSuperAdmin()
  ) {

    showToast("❌ Action non autorisée");

    return;
  }

  // ✅ Protection compte principal
  if (profile.username === "bbah-admin") {

    showToast("⚠️ Impossible de désactiver le compte principal");

    return;
  }

  const newStatus = !profile.active;

  if (newStatus && isSuperAdmin()) {
    const { error: activateError } =
      await supabaseClient.functions.invoke(
        "password-reset-activate",
        {
          body: {
            userId
          }
        }
      );

    if (activateError) {
      console.error(activateError);
      showToast("❌ Erreur lors de l'activation");
      return;
    }
  } else if (newStatus) {
    showToast("⚠️ Seul le super-administrateur peut activer un compte");
    return;
  } else {
    let updateQuery = supabaseClient
      .from("profiles")
      .update({
        active: newStatus
      })
      .eq("id", userId);

    if (!isSuperAdmin()) {
      updateQuery = updateQuery.eq(
        "shop_id",
        currentShop.id
      );
    }

    const { error } = await updateQuery;

    if (error) {
      console.error(error);
      showToast("❌ Erreur mise à jour");
      return;
    }
  }

  let users = JSON.parse(localStorage.getItem("users") || "[]");

  users = users.map(u => {

    if (u.id === userId) {
      u.active = newStatus;
    }

    return u;
  });

  localStorage.setItem("users", JSON.stringify(users));

  showToast("✅ Statut utilisateur modifié");

  await renderUsers();
}


/************************************************************
 * FUNCTION : Supprimer un user
 ************************************************************/
async function deleteUser(userId) {

  //console.log("🗑 Suppression userId:", userId);

  const currentShop = getCurrentShop();

  if (!isSuperAdmin() && !currentShop?.id) {

    showToast("❌ Magasin introuvable");

    return;
  }

  const currentUserId = localStorage.getItem("userId");

  // ✅ Empêcher l'auto-suppression
  if (currentUserId === userId) {

    showToast("⚠️ Impossible de supprimer votre propre compte");

    return;
  }

  if (!userId || userId === "undefined") {

    showToast("Utilisateur invalide");

    return;
  }

  let profileQuery = supabaseClient
    .from("profiles")
    .select("id, username, role")
    .eq("id", userId);

  if (!isSuperAdmin()) {

    profileQuery = profileQuery.eq(
      "shop_id",
      currentShop.id
    );
  }

  const {
    data: profile,
    error: profileError
  } = await profileQuery.single();

  if (profileError || !profile) {

    showToast("❌ Utilisateur introuvable");

    return;
  }

  // ✅ Seul le super-admin peut gérer les super-admin
  if (
    profile.role === "super_admin" &&
    !isSuperAdmin()
  ) {

    showToast("❌ Action non autorisée");

    return;
  }

  // ✅ Protection compte principal
  if (profile.username === "bbah-admin") {

    showToast("⚠️ Impossible de supprimer le compte principal");

    return;
  }

  if (
    !confirm(
      `Supprimer ${profile.username} ?`
    )
  ) {
    return;
  }

  let deleteQuery = supabaseClient
    .from("profiles")
    .delete()
    .eq("id", userId);

  if (!isSuperAdmin()) {

    deleteQuery = deleteQuery.eq(
      "shop_id",
      currentShop.id
    );
  }

  const { data, error } =
    await deleteQuery.select();

  if (error) {

    console.error(error);

    showToast("❌ Erreur suppression");

    return;
  }

  let users = JSON.parse(
    localStorage.getItem("users") || "[]"
  );

  users = users.filter(
    u => u.id !== userId
  );

  localStorage.setItem("users", JSON.stringify(users));

  showToast("✅ Utilisateur supprimé", "success");

  await renderUsers();
}
/************************************************************
 * FUNCTION : USERS
 ************************************************************/
function showUsers() {
  //CACHER LES AUTRES SECTIONS
  hideAllSectionsForms();
  document.getElementById("importSection").style.display = "none";
  document.getElementById("costSection").style.display = "none";

  document.getElementById("formSection").style.display = "none";
  document.getElementById("usersSection").style.display = "block";
  document.getElementById("pdfContainer").style.display = "block";

  renderUsers(); // ✅ recharge la liste
}

/************************************************************
 * FUNCTION : CACHER LA SECTION USER
 ************************************************************/
function hideUsers() {
  //document.getElementById("usersSection").classList.add("hidden");
  document.getElementById("usersSection").style.display = "none";
}
/*CACHE TOUTES LES SECTION : INFO MAG, USER, FORM CREATION USER*/
function hideAllSectionsForms() {
  document.getElementById("infoShop").style.display = "none";
  document.getElementById("formRegister").style.display = "none";
  document.getElementById("usersSection").style.display = "none";
  document.getElementById("shopsSection").style.display = "none";
  document.getElementById("costSection").style.display = "none";
}

/************************************************************
 * INFO MAGASIN POUR HEADER TICKET DE CAISSE
 ***********************************************************/

async function showStoreInfo() {
  // ✅ cacher les autres sections si besoin

  hideAllSectionsForms();

  // ✅ afficher la section magasin
  document.getElementById("infoShop").style.display = "block";
  document.getElementById("pdfContainer").style.display = "block";
  document.getElementById("subscriptionInfoCard").style.display = "block";
  document.getElementById("formSection").style.display = "none";
  document.getElementById("importSection").style.display = "none";
  document.getElementById("costSection").style.display = "none";

  loadStoreForm();
  await renderSubscriptionInfo();

}

/************************************************************
 * PERMET DE CHARGER LES MAGASINS
 ***********************************************************/
async function populateShopsSelect() {

  const select = document.getElementById("userShop");

  if (!select) return;

  try {

    const { data: shops, error } = await supabaseClient
      .from("shops")
      .select("*")
      .order("name");

    if (error) throw error;

    select.innerHTML =
      '<option value="">Choisir un magasin</option>';

    shops.forEach(shop => {

      select.innerHTML += `
        <option value="${shop.id}">
          ${shop.name}
        </option>
      `;

    });

  } catch (err) {

    console.error(err);

  }
}

/************************************************************
 * INFO MAGASIN FORM REGISTER
 ***********************************************************/

async function saveStoreInfo() {

  if (!navigator.onLine) {
    showToast("📴 La mise à jour d'une fiche magsin nécessite une connexion Internet");

    return;
  }

  const name = document.getElementById("storeName").value.trim().toUpperCase();
  const phone = document.getElementById("storePhone").value.trim();
  const address = document.getElementById("storeAddress").value.trim().toUpperCase();
  const plan = document.getElementById("subscriptionPlan").value;
  const subscription_plan = getSubscriptionData(plan);

  if (!subscription_plan) {
    showToast("Formule invalide");
    return;
  }

  // Vérification des champs obligatoires
  if (!name) {
    showToast("⚠️ Nom du magasin obligatoire");
    return;
  }
  if (!phone) {
    showToast("⚠️ Téléphone obligatoire");
    return;
  }
  if (!address) {
    showToast("⚠️ Adresse obligatoire");
    return;
  }
  if (!plan) {
    showToast("⚠️ Sélectionnez une formule d'abonnement");
    return;
  }

  const store = {
    name,
    phone,
    address,
    subscription_plan: plan,
    max_users: subscription_plan.maxUsers,
    monthly_price: subscription_plan.monthlyPrice
  };

  store.created_by = (await supabaseClient.auth.getUser()).data.user.id;

  try {

    // ✅ Création d'un nouveau magasin
    if (!currentShopId) {

      const { data, error } = await supabaseClient
        .from("shops")
        .insert([store])
        .select()
        .single();

      if (error) throw error;

      currentShopId = data.id;

      //AJOUT DU NOUVEAU MAGASIN CREER PAR L'ADMIN
      const role = localStorage.getItem("userRole");

      if (role === "admin") {

        //const currentUserId = localStorage.getItem("userId");

        await supabaseClient.rpc(
          "assign_my_shop",
          {
            p_shop_id: data.id
          }
        );
      }

      //PROFIL ADMIN
      const profile = await getCurrentProfile();

      if (profile &&
        profile.role === "admin" &&
        !profile.shop_id) {

        const { error: profileError } =
          await supabaseClient
            .from("profiles")
            .update({
              shop_id: data.id
            })
            .eq("id", profile.id);

        if (!profileError) {

          console.log("✅ Admin associé au magasin");

        }
      }
      await loadCurrentShop();

      localStorage.setItem("storeInfo", JSON.stringify(data));

      window.location.reload();
      showToast("✅ Magasin créé", "success");

    }

    // ✅ Mise à jour magasin existant
    else {

      const { error } = await supabaseClient
        .from("shops")
        .update(store)
        .eq("id", currentShopId);

      if (error) throw error;

      localStorage.setItem(
        "storeInfo",
        JSON.stringify({
          id: currentShopId,
          ...store
        })
      );

      showToast("✅ Magasin mis à jour", "success");
    }

    //console.log("✅ Magasin sauvegardé :", store);

    closeStoreInfo();

  } catch (error) {

    console.error(error);

    showToast("❌ Erreur lors de la sauvegarde", "error");

  }

}


/************************************************************
 * FUNCTION : CHARGER LE MAGASIN EXISTANT
 ************************************************************/
async function loadStoreForm() {

  const currentShop = getCurrentShop();

  if (!currentShop?.id) {
    return;
  }

  const store = await db.shops.get(
    currentShop.id
  );

  if (!store) {

    document.getElementById("storeName").value = "";
    document.getElementById("storePhone").value = "";
    document.getElementById("storeAddress").value = "";

    currentShopId = null;

    return;
  }

  currentShopId = store.id;

  document.getElementById("storeName").value = store.name || "";

  document.getElementById("storePhone").value = store.phone || "";

  document.getElementById("storeAddress").value = store.address || "";
}


/*BOUTON RETOUR*/
function closeStoreInfo() {
  document.getElementById("infoShop").style.display = "none";
}

/************************************************************
 * FUNCTION : Charge le magasin courant
 ************************************************************/

function getCurrentShop() {
  const storeInfo = localStorage.getItem("storeInfo");

  return storeInfo ? JSON.parse(storeInfo) : null;
}

function resetCurrencyRateInputs() {
  const eurInput = document.getElementById("eurGnfRate");
  const usdInput = document.getElementById("usdGnfRate");
  if (!eurInput || !usdInput) return;

  eurInput.value = "";
  usdInput.value = "";
  updateCurrencyRatesSaveButton();
}

function updateCurrencyRatesSaveButton() {
  const eurInput = document.getElementById("eurGnfRate");
  const usdInput = document.getElementById("usdGnfRate");
  const saveButton = document.getElementById("saveCurrencyRatesButton");
  if (!eurInput || !usdInput || !saveButton) return;

  saveButton.disabled = eurInput.value.trim() === "" && usdInput.value.trim() === "";
}

async function saveCurrencyRates() {
  const shop = getCurrentShop();
  const eurValue = document.getElementById("eurGnfRate").value;
  const usdValue = document.getElementById("usdGnfRate").value;

  if (eurValue.trim() === "" && usdValue.trim() === "") {
    showToast("Saisissez au moins un taux avant l’enregistrement.", "warning");
    return;
  }

  const eurRate = eurValue === "" ? shop?.eur_gnf_rate ?? null : Number(eurValue);
  const usdRate = usdValue === "" ? shop?.usd_gnf_rate ?? null : Number(usdValue);

  if (!shop?.id) {
    showToast("Aucune boutique active.", "error");
    return;
  }
  if (
    (eurRate !== null && (!Number.isFinite(eurRate) || eurRate <= 0)) ||
    (usdRate !== null && (!Number.isFinite(usdRate) || usdRate <= 0))
  ) {
    showToast("Les taux doivent être des nombres supérieurs à zéro.", "error");
    return;
  }
  if (!navigator.onLine) {
    showToast("Connectez-vous à Internet pour enregistrer les taux.", "warning");
    return;
  }

  try {
    const { data: authData, error: authError } = await supabaseClient.auth.getUser();
    if (authError) throw authError;
    if (!authData.user?.id) {
      showToast("Impossible d'identifier l'utilisateur connecté.", "error");
      return;
    }

    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("username")
      .eq("id", authData.user.id)
      .single();
    if (profileError) throw profileError;
    if (!profile?.username) {
      showToast("Impossible de récupérer le nom de l'utilisateur connecté.", "error");
      return;
    }

    const { data, error } = await supabaseClient
      .from("shops")
      .update({
        eur_gnf_rate: eurRate,
        usd_gnf_rate: usdRate,
        currency_rates_updated_by: authData.user.id,
        currency_rates_updated_by_username: profile.username
      })
      .eq("id", shop.id)
      .select()
      .single();
    if (error) throw error;

    localStorage.setItem("storeInfo", JSON.stringify(data));
    await db.shops.put(data);
    document.getElementById("eurGnfRate").value = "";
    document.getElementById("usdGnfRate").value = "";
    updateCurrencyRatesSaveButton();
    showToast("Taux enregistrés.", "success");
  } catch (error) {
    console.error("Erreur d'enregistrement des taux :", error);
    showToast("Impossible d'enregistrer les taux de conversion.", "error");
  }
}

/************************************************************
 * SECTION GESTION DES MAGASINS 
 ***********************************************************/
//AFFICHE LES MAGASIN -->MENU MAGASIN
async function showShops() {

  hideAllSectionsForms();

  document.getElementById("shopsSection").style.display = "block";
  document.getElementById("formSection").style.display = "none";
  document.getElementById("importSection").style.display = "none";
  document.getElementById("pdfContainer").style.display = "block";

  await renderShops();
}

/************************************************************
 * FUNCTION : CHARGE LES MAGASINS
 ************************************************************/
async function renderShops() {

  const container =
    document.getElementById("shopsList");

  container.innerHTML = "";

  let shops = [];
  let users = [];

  try {

    if (!navigator.onLine) {

      shops = await db.shops.toArray();

      users = await db.profiles.toArray();

    } else {

      const {
        data: shopsData,
        error
      } = await supabaseClient
        .from("shops")
        .select("*")
        .order("name");

      if (error) {
        throw error;
      }

      const {
        data: usersData
      } = await supabaseClient
        .from("profiles")
        .select("shop_id, username, role");

      shops = shopsData || [];
      users = usersData || [];
    }
    const {
      data: statsData
    } = await supabaseClient.rpc(
      "get_shop_stats"
    );

    const statsMap = new Map(
      (statsData || []).map(stat => [
        stat.shop_id,
        stat
      ])
    );

    const shopsWithStats = shops.map(shop => {

      const shopUsers =
        users.filter(
          u => u.shop_id === shop.id
        );

      const admins =
        shopUsers.filter(
          u => u.role === "admin"
        );

      const adminNames =
        admins
          .map(a => a.username)
          .join(", ");

      const stats =
        statsMap.get(shop.id) || {};
      console.log(stats);

      return {

        ...shop,

        usersCount:
          shopUsers.length,

        adminNames:
          adminNames || "Non défini",

        productsCount:
          stats.products_count || 0,

        salesCount:
          stats.sales_count || 0,

        movementsCount:
          stats.movements_count || 0,

        salesReturnCount:
          stats.sales_return_count || 0,

        lastSync:
          stats.last_sync
            ? new Date(stats.last_sync)
              .toLocaleString("fr-FR")
            : "-"

      };

    });


    displayShops(shopsWithStats);

  } catch (error) {

    console.error(error);

  }

}

/************************************************************
 * FUNCTION : Liste des magasins abonnés
 ************************************************************/

function displayShops(shops) {

  const container = document.getElementById("shopsList");

  container.innerHTML = "";

  shops.forEach(shop => {

    const div = document.createElement("div");

    div.className = "shop-item";

    div.innerHTML = `
  <div>

    <strong>
      🏪 ${shop.name}
    </strong>

    <br>

    <small>
    👑 Admin (s) :
    ${shop.adminNames}
  </small>

  <br>

    <small>
      📞 ${shop.phone || "-"}
    </small>

    <br>

    <small>
    👥 Utilisateurs :
    ${shop.usersCount || 0} / ${shop.max_users || 0}
    </small>

    <br>

    <small>
      📦 Formule :
       ${shop.subscription_plan || "-"}
    </small>

    <br>

    <small>
      📦 Produits :
     ${shop.productsCount}
    </small>

    <br>

   <small>
    🧾 Ventes :
     ${shop.salesCount}
   </small>

   <br>

  <small>
   🔄 Mouvements :
   ${shop.movementsCount}
  </small> <br>

   <small>
   ↩️ Retours client :
   ${shop.salesReturnCount}
  </small>

  <br>

  <small>
  🕒 Dernière synchro :
  ${shop.lastSync || "-"}
  </small>

  <br>

    <small>
      📅 Créé le :
      ${formatDate(shop.created_at)}
    </small>

  </div>

  <div class="actions">

    <button
      onclick="toggleShop(
        '${shop.id}',
        ${shop.active}
      )">

      ${shop.active
        ? "✅"
        : "⛔"}

    </button>

  </div>
`;

    container.appendChild(div);

  });

}

/************************************************************
 * FUNCTION : Activer/désactiver un magasin
 ************************************************************/
async function toggleShop(shopId, currentStatus) {

  const { error } =
    await supabaseClient
      .from("shops")
      .update({
        active: !currentStatus
      })
      .eq("id", shopId);

  if (error) {

    showToast("❌ Erreur mise à jour");

    return;
  }

  showToast("✅ Statut magasin mis à jour");

  await renderShops();
}

/************************************************************
 * DETECTER L'ADMIN SANS MAGASIN
 ***********************************************************/
async function hasShopAssigned() {

  const username = localStorage.getItem("username");

  if (!username) {
    return false;
  }

  try {

    const { data, error } =
      await supabaseClient
        .from("profiles")
        .select("shop_id")
        .eq("username", username)
        .single();

    if (error) {
      throw error;
    }

    return !!data?.shop_id;

  } catch (error) {

    console.warn("📴 Vérification locale du magasin");

    const profiles = await db.profiles.toArray();

    const profile =
      profiles.find(
        p => p.username === username
      );

    return !!profile?.shop_id;

  }

}

/************************************************************
 * Bloque l'application tant qu'aucun magasin n'est créé
 ***********************************************************/
function lockAppUntilStoreCreated() {

  // Masquer la zone produits
  document.getElementById("tableCard")?.style.setProperty(
    "display",
    "none"
  );

  // Masquer la synthèse
  document.querySelector(".sales-summary")?.style.setProperty(
    "display",
    "none"
  );

  // Désactiver la recherche
  const searchInput =
    document.getElementById("searchInput");

  if (searchInput) {

    searchInput.disabled = true;
    searchInput.placeholder =
      "Créez votre magasin pour commencer";

  }

  // Désactiver tous les boutons
  document
    .querySelectorAll("button")
    .forEach(button => {

      const text =
        button.textContent
          .trim()
          .toLowerCase();

      // Boutons autorisés
      const allowedButtons = [

        "enregistrer",
        "déconnexion"
      ];

      const isAllowed =
        allowedButtons.some(
          allowed =>
            text.includes(
              allowed
            )
        );

      if (isAllowed) {
        return;
      }

      button.disabled = true;
      button.style.opacity = "0.5";
      button.style.cursor =
        "not-allowed";

    });

}

/************************************************************
 * Retourne les informations du forfait
 ***********************************************************/
// 
function getSubscriptionData(plan) {

  switch (plan) {
    case "starter":
      return {
        maxUsers: 2,
        monthlyPrice: 200000
      };
    case "business":
      return {
        maxUsers: 5,
        monthlyPrice: 250000
      };
    case "enterprise":
      return {
        maxUsers: 10,
        monthlyPrice: 400000
      };
    default:
      return null;
  }

}

/************************************************************
 * Retourne le nombre d'utilisateurs
 ***********************************************************/

async function getShopUserUsage(shopId) {

  try {

    const { data: shop } =
      await supabaseClient
        .from("shops")
        .select("max_users")
        .eq("id", shopId)
        .single();

    const { count } =
      await supabaseClient
        .from("profiles")
        .select("*", {
          count: "exact",
          head: true
        })
        .eq("shop_id", shopId);

    return {
      currentUsers: count,
      maxUsers: shop.max_users
    };

  } catch {

    const shop = await db.shops.get(shopId);
    const profiles = await db.profiles.toArray();

    return {
      currentUsers:
        profiles.filter(
          p => p.shop_id === shopId
        ).length,
      maxUsers:
        shop?.max_users || 0
    };

  }

}
/************************************************************
 * Affichage info consommation
 ***********************************************************/

async function renderSubscriptionInfo() {

  const currentShop = getCurrentShop();

  if (!currentShop) return;

  const profiles = await db.profiles
    .where("shop_id")
    .equals(currentShop.id)
    .toArray();

  const currentUsers =
    profiles.length;

  const maxUsers =
    currentShop.max_users || 0;

  const percentage =
    maxUsers > 0
      ? (currentUsers / maxUsers) * 100
      : 0;

  document.getElementById(
    "subscriptionInfoCard"
  ).style.display = "block";

  document.getElementById(
    "subscriptionPlanLabel"
  ).textContent =
    currentShop.subscription_plan || "-";

  document.getElementById(
    "currentUsersCount"
  ).textContent =
    currentUsers;

  document.getElementById(
    "maxUsersCount"
  ).textContent =
    maxUsers;

  document.getElementById(
    "subscriptionPrice"
  ).textContent =
    formatPrice(
      currentShop.monthly_price || 0
    ) + " GNF/mois";

  document.getElementById(
    "subscriptionProgressBar"
  ).style.width =
    percentage + "%";

}


function renderLoadMore(totalProducts) {

  const container = document.getElementById("pagination");

  if (!container) return;

  if (visibleProducts >= totalProducts) {

    container.innerHTML = "";

    return;
  }

  container.innerHTML = `
    <button
      class="btn btn-primary"
      onclick="showMoreProducts()"
    >
      📦 Afficher plus
      (${totalProducts - visibleProducts} restants)
    </button>
  `;
}

function showMoreProducts() {

  visibleProducts += 10;

  render();

}