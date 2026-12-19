/* E-Logbook GMP — Authentification : connexion et déconnexion. Version 9.4. */

// Authentification locale uniquement – aucun appel API en environnement Local-dev.
async function login(e){
 e.preventDefault();
 const username=$("loginEmail").value.trim().toLowerCase(),password=$("loginPassword").value,submit=$("loginForm").querySelector('[type="submit"]');
 if(submit)submit.disabled=true;
 try{
  currentMode="local";loadDB();
  const user=db.users.find(u=>u.username.toLowerCase()===username&&u.active!==false);
  if(!user||String(user.password||"")!==password)throw Object.assign(new Error("Identifiant ou mot de passe local incorrect."),{status:401});
  currentUser={...user};
  db.structures=Array.isArray(db.structures)&&db.structures.length?db.structures:db.companies.flatMap(company=>DEPARTMENTS.map((name,index)=>({id:company.id+"-"+(index+1),company_id:company.id,name,active:true})));
  db.registers=Array.isArray(db.registers)?db.registers:[];
  db.operation_events=Array.isArray(db.operation_events)?db.operation_events:[];
  saveDB();setUserHeader();refreshAll();page("dashboard");showApp();$("loginPassword").value="";
 }catch(error){
  currentUser=null;showLogin(error.status===401?"Identifiant ou mot de passe incorrect, ou compte désactivé.":(error.message||"Échec de l’initialisation de la session."));
 }finally{if(submit)submit.disabled=false;}
}
async function logout(){currentUser=null;showLogin("Session fermée.");$("loginPassword").value="";}
