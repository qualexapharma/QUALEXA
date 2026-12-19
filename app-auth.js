// Authentification et gestion de session (Local / Cloud).
async function login(e){
    e.preventDefault();
    const username=$("loginEmail").value.trim().toLowerCase(),password=$("loginPassword").value;
    const submit=$("loginForm").querySelector('[type="submit"]');if(submit)submit.disabled=true;
    try{
      if(currentMode === "local"){
        loadDB();
        const user=db.users.find(u=>u.username.toLowerCase()===username&&u.active!==false);
        if(!user || String(user.password||"")!==password) throw Object.assign(new Error("Identifiant ou mot de passe local incorrect."),{status:401});
        currentUser={...user};
        db.structures=Array.isArray(db.structures)&&db.structures.length?db.structures:db.companies.flatMap(company=>DEPARTMENTS.map((name,index)=>({id:`${company.id}-${index+1}`,company_id:company.id,name,active:true})));
        db.registers=Array.isArray(db.registers)?db.registers:[];
        db.operation_events=Array.isArray(db.operation_events)?db.operation_events:[];
        saveDB();
      } else {
        await apiFetch("/api/login",{method:"POST",body:JSON.stringify({username,password})});
        currentUser=await apiFetch("/api/me");
        await loadCloudData();
      }
      // Préparer l'interface avant de l'afficher : une erreur de rendu ne doit
      // jamais laisser l'application visible avec currentUser réinitialisé.
      setUserHeader();refreshAll();page("dashboard");showApp();
      $("loginPassword").value="";
    }catch(error){
      currentUser=null;
      showLogin(error.status===401?"Identifiant ou mot de passe incorrect, ou compte désactivé.":(error.message||"Échec de l'initialisation de la session."));
    }finally{if(submit)submit.disabled=false;}
  }
  async function logout(){
    if(currentMode === "cloud"){try{await apiFetch("/api/logout",{method:"POST",body:"{}"});}
    catch(error){console.warn("Fermeture de session côté serveur :",error.message);}}
    currentUser=null;db={users:[],equipment:[],entries:[],audit_events:[],operation_counters:{},settings:{cleaning_validity_days:7,company_structure:{}},companies:[]};
    showLogin("Session fermée.");$("loginPassword").value="";
  }
