/* Authentification locale et accès au portail QUALEXA. */
/* Session locale de développement : persiste lors d'un rafraîchissement du même onglet. */
const QUALEXA_LOCAL_SESSION_KEY = "qualexa_local_auth_session_v1";
function persistLocalSession(user) {
  try { sessionStorage.setItem(QUALEXA_LOCAL_SESSION_KEY, JSON.stringify({ userId: String(user.id), username: String(user.username || "") })); }
  catch (error) { console.warn("[QUALEXA AUTH] Stockage de session indisponible.", error); }
}
function clearLocalSession() { try { sessionStorage.removeItem(QUALEXA_LOCAL_SESSION_KEY); } catch (_) {} }
function restoreLocalSession() {
  try {
    const raw = sessionStorage.getItem(QUALEXA_LOCAL_SESSION_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || !saved.userId) { clearLocalSession(); return false; }
    currentMode = "local";
    loadDB();
    const user = db.users.find(item => String(item.id) === String(saved.userId) && String(item.username || "").toLowerCase() === String(saved.username || "").toLowerCase());
    if (!user || user.active === false) { clearLocalSession(); currentUser = null; return false; }
    currentUser = { ...user };
    db.structures = Array.isArray(db.structures) && db.structures.length ? db.structures : db.companies.flatMap(company => DEPARTMENTS.map((name, index) => ({ id: company.id + "-" + (index + 1), company_id: company.id, name, active: true })));
    db.registers = Array.isArray(db.registers) ? db.registers : [];
    db.operation_events = Array.isArray(db.operation_events) ? db.operation_events : [];
    showModuleHub();
    console.info("[QUALEXA AUTH] Session restaurée après actualisation.");
    return true;
  } catch (error) { clearLocalSession(); currentUser = null; console.warn("[QUALEXA AUTH] Restauration impossible.", error); return false; }
}

async function login(e){
 e.preventDefault();
 const username=$("loginEmail").value.trim().toLowerCase(),password=$("loginPassword").value,submit=$("loginForm").querySelector('[type="submit"]');
 if(submit)submit.disabled=true;
 try{
  currentMode="local";loadDB();
  const now=new Date();
  const authenticate=window.QUALEXA_AUTHENTICATION?.authenticateLocalUser;
  let result;
  if(typeof authenticate==="function"){
   result=authenticate({users:db.users,username,password,now});
  }else{
   // Compatibilité autonome si le script historique est chargé sans le bootstrap ES module.
   const user=db.users.find(u=>u.username.toLowerCase()===username);
   if(!user)result={ok:false,reason:"unknown_user",status:401,message:"Identifiant ou mot de passe incorrect.",username};
   else if(user.active===false)result={ok:false,reason:"inactive_user",status:403,message:"Compte désactivé. Contacte l’administrateur.",user};
   else if(user.login_locked_until&&new Date(user.login_locked_until)>now)result={ok:false,reason:"locked_user",status:423,message:"Compte temporairement bloqué après cinq échecs. Réessaie après expiration ou contacte l’administrateur.",user};
   else{
    if(user.login_locked_until&&new Date(user.login_locked_until)<=now){user.login_locked_until=null;user.login_failed_attempts=0;}
    if(String(user.password||"")!==password){
     const previousAttempts=Number(user.login_failed_attempts)||0;
     user.login_failed_attempts=previousAttempts+1;
     if(user.login_failed_attempts>=5)user.login_locked_until=new Date(now.getTime()+15*60000).toISOString();
     result={ok:false,reason:"invalid_password",status:401,message:user.login_locked_until?"Compte temporairement bloqué après cinq échecs. Contacte un administrateur ou modérateur.":"Identifiant ou mot de passe incorrect.",user,previousAttempts,failedAttempts:user.login_failed_attempts,lockedUntil:user.login_locked_until||null};
    }else{user.login_failed_attempts=0;user.login_locked_until=null;result={ok:true,user};}
   }
  }
  if(!result.ok){
   if(result.reason==="unknown_user"){
    audit("LOGIN_FAILED","authentication",username,"Échec de connexion pour identifiant "+username,null,{username},"Identifiant inconnu");
    saveDB();
   }else if(result.reason==="invalid_password"){
    audit("LOGIN_FAILED","users",result.user.id,"Échec de connexion pour identifiant "+username,{failed_attempts:result.previousAttempts},{failed_attempts:result.failedAttempts,locked_until:result.lockedUntil},"Mot de passe incorrect ; aucun mot de passe enregistré dans l’audit");
    saveDB();
   }
   throw Object.assign(new Error(result.message||"Échec de connexion."),{status:result.status||401});
  }
  const user=result.user;
  currentUser={...user};
  persistLocalSession(currentUser);
  db.structures=Array.isArray(db.structures)&&db.structures.length?db.structures:db.companies.flatMap(company=>DEPARTMENTS.map((name,index)=>({id:company.id+"-"+(index+1),company_id:company.id,name,active:true})));
  db.registers=Array.isArray(db.registers)?db.registers:[];
  db.operation_events=Array.isArray(db.operation_events)?db.operation_events:[];
  migrateEntryStructureIds();
  audit("LOGIN_SUCCESS","users",user.id,"Connexion réussie pour "+username,null,{username},"Connexion locale");
  saveDB();$("loginPassword").value="";showModuleHub();
 }catch(error){currentUser=null;clearLocalSession();showLogin(error.message||"Échec de l’initialisation de la session.");}
 finally{if(submit)submit.disabled=false;}
}
async function logout(){
  const userAtLogout=currentUser;
  // Fermer immédiatement la session, même si l’écriture de l’audit échoue.
  clearLocalSession();
  currentUser=null;
  try {
    if(userAtLogout) audit("LOGOUT","users",userAtLogout.id,"Déconnexion de "+userAtLogout.username,null,{username:userAtLogout.username},"Déconnexion utilisateur");
  } catch(error) {
    console.error("[QUALEXA AUTH] Échec de journalisation de la déconnexion.",error);
  } finally {
    document.getElementById("coreAdminView")?.classList.add("hidden");
    document.querySelectorAll("#deviWorkspace,#riskiWorkspace,#qaAcademyWorkspace,#networkWorkspace").forEach(node=>node.classList.add("hidden"));
    showLogin("Session QUALEXA fermée.");
    const password=document.getElementById("loginPassword");
    if(password) password.value="";
  }
}
// Gestion centralisée par délégation : fonctionne depuis Q-LOGBOOK, le portail et CORE.
if(!window.__QUALEXA_LOGOUT_HANDLER_READY__){
  window.__QUALEXA_LOGOUT_HANDLER_READY__=true;
  document.addEventListener("click",event=>{
    const button=event.target.closest("#logoutBtn,#moduleLogoutBtn,#coreAdminLogoutBtn,[data-qualexa-logout]");
    if(!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    logout();
  },true);
}


// Liaison directe du formulaire : indépendante de l'initialisation des écrans métier.
(function bindQualexaLoginForm(){
  const form=document.getElementById("loginForm");
  if(!form || form.dataset.authSubmitBound==="true") return;
  form.dataset.authSubmitBound="true";
  form.addEventListener("submit",login);
})();

// Fenêtre d'authentification flottante QUALEXA.
(function initQualexaLoginModal(){
 if(window.__QUALEXA_LOGIN_MODAL_READY__)return;
 window.__QUALEXA_LOGIN_MODAL_READY__=true;
 const closeLogin=()=>{
  const modal=document.getElementById("loginView");
  if(!modal||modal.classList.contains("hidden"))return;
  modal.classList.add("hidden");
  document.body.classList.remove("qx-login-open");
  const message=document.getElementById("loginMessage");if(message)message.textContent="";
  document.querySelector("[data-open-login]")?.focus();
 };
 document.addEventListener("click",event=>{
  const opener=event.target.closest("[data-open-login]");
  if(opener){event.preventDefault();if(typeof showLogin==="function")showLogin("");return;}
  if(event.target.closest("[data-back-landing]")){event.preventDefault();closeLogin();return;}
  if(event.target.id==="loginView")closeLogin();
  if(event.target.closest("#toggleLoginPassword")){
   const input=document.getElementById("loginPassword"),button=document.getElementById("toggleLoginPassword");
   if(!input||!button)return;
   const visible=input.type==="password";input.type=visible?"text":"password";
   button.textContent=visible?"Masquer":"Afficher";
   button.setAttribute("aria-label",visible?"Masquer le mot de passe":"Afficher le mot de passe");
   button.setAttribute("aria-pressed",String(visible));
  }
 });
 document.addEventListener("keydown",event=>{
  const modal=document.getElementById("loginView");
  if(event.key==="Escape"&&modal&&!modal.classList.contains("hidden"))closeLogin();
 });
})();

// La restauration est déclenchée par le bootstrap après le chargement de tous les scripts métier,
// notamment des fonctions de permissions déclarées dans 09-users-permissions.js.
window.restoreQualexaLocalSession = restoreLocalSession;
