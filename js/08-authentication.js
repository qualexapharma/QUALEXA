/* Authentification locale et accès au portail QUALEXA. */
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
