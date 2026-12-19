/************************************************************
 * 🔐 AUTHENTIFICATION
 ************************************************************/

function initAuth() {

  const role = localStorage.getItem("userRole");

  if (!role || role !== "admin" && role !== "super_admin") {
    window.location.href = "login.html";
    return false;
  }

  const app = document.getElementById("app");
  if (app) {
    app.style.display = "block";
  }

  return true;
}

/************************************************************
 * 🔐 DECONNEXION
 ************************************************************/

/*async function logout() {

  if (!confirm("Voulez-vous vous déconnecter ?")) return;
  // ✅ fermer boutique si ouverte
  if (typeof shopWindow !== "undefined" && shopWindow && !shopWindow.closed) {
    shopWindow.close();
  }
  //Déconnexion Supabase
  await supabaseClient.auth.signOut();

  // Vider IndexedDB
  await Promise.all(db.tables.map(table => table.clear()));

  // Vider LocalStorage
  localStorage.clear();
  // Vider SessionStorage
  sessionStorage.clear();

  // ✅ supprimer uniquement la session (IMPORTANT)
  localStorage.removeItem("isLoggedIn");
  localStorage.removeItem("userRole");
  localStorage.removeItem("lastActivity");

  // ✅ redirection vers login
  window.location.href = "login.html";


}*/
// ======================================
// DÉCONNEXION UTILISATEUR
// ======================================

async function logout() {

  if (!confirm("Voulez-vous vous déconnecter ?")) return;

  // Récupérer la session active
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

      if (error) {
        console.error(
          "Erreur libération session :",
          error
        );

        alert(
          "Impossible de libérer la session. Vérifiez votre connexion Internet."
        );

        return;
      }

      if (data !== true) {
        console.warn(
          "Session non libérée : identifiant différent."
        );
      }

    } catch (err) {

      console.error(
        "Erreur déconnexion :",
        err
      );

      alert(
        "Impossible de contacter le serveur. Réessayez lorsque vous serez connecté."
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
      "Erreur Supabase Auth :",
      signOutError
    );
  }

  // ==============================
  // 3. NETTOYAGE LOCAL
  // ==============================

  localStorage.clear();
  sessionStorage.clear();

  // Ne pas supprimer IndexedDB ici.
  // Les données non synchronisées sont conservées.

  // ==============================
  // 4. REDIRECTION
  // ==============================

  window.location.href = "login.html";
}