/* Authentification locale et accès au portail QUALEXA. */
async function login(e){
 e.preventDefault();
 const username=$("loginEmail").value.trim().toLowerCase(),password=$("loginPassword").value,submit=$("loginForm").querySelector('[type="submit"]');
 if(submit)submit.disabled=true;
 try{
  currentMode="local";loadDB();
  const user=db.users.find(u=>u.username.toLowerCase()===username);
  const now=new Date();
  if(!user){audit("LOGIN_FAILED","authentication",username,"Échec de connexion pour identifiant "+username,null,{username},"Identifiant inconnu");saveDB();throw Object.assign(new Error("Identifiant ou mot de passe incorrect."),{status:401});}
  if(user.active===false)throw Object.assign(new Error("Compte désactivé. Contacte l’administrateur."),{status:403});
  if(user.login_locked_until&&new Date(user.login_locked_until)>now)throw Object.assign(new Error("Compte temporairement bloqué après cinq échecs. Réessaie après expiration ou contacte l’administrateur."),{status:423});
  if(user.login_locked_until&&new Date(user.login_locked_until)<=now){user.login_locked_until=null;user.login_failed_attempts=0;}
  if(String(user.password||"")!==password){
    const previous=Number(user.login_failed_attempts)||0;
    user.login_failed_attempts=previous+1;
    if(user.login_failed_attempts>=5)user.login_locked_until=new Date(now.getTime()+15*60000).toISOString();
    audit("LOGIN_FAILED","users",user.id,"Échec de connexion pour identifiant "+username,{failed_attempts:previous},{failed_attempts:user.login_failed_attempts,locked_until:user.login_locked_until||null},"Mot de passe incorrect ; aucun mot de passe enregistré dans l’audit");
    saveDB();
    throw Object.assign(new Error(user.login_locked_until?"Compte temporairement bloqué après cinq échecs. Contacte un administrateur ou modérateur.":"Identifiant ou mot de passe incorrect."),{status:401});
  }
  user.login_failed_attempts=0;user.login_locked_until=null;
  currentUser={...user};
  db.structures=Array.isArray(db.structures)&&db.structures.length?db.structures:db.companies.flatMap(company=>DEPARTMENTS.map((name,index)=>({id:company.id+"-"+(index+1),company_id:company.id,name,active:true})));
  db.registers=Array.isArray(db.registers)?db.registers:[];
  db.operation_events=Array.isArray(db.operation_events)?db.operation_events:[];
  migrateEntryStructureIds();
  audit("LOGIN_SUCCESS","users",user.id,"Connexion réussie pour "+username,null,{username},"Connexion locale");
  saveDB();$("loginPassword").value="";showModuleHub();
 }catch(error){currentUser=null;showLogin(error.message||"Échec de l’initialisation de la session.");}
 finally{if(submit)submit.disabled=false;}
}
async function logout(){if(currentUser)audit("LOGOUT","users",currentUser.id,"Déconnexion de "+currentUser.username,null,{username:currentUser.username},"Déconnexion utilisateur");currentUser=null;showLogin("Session QUALEXA fermée.");$("loginPassword").value="";}
