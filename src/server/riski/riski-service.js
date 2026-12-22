import { createPostgresRiskiRepository } from "./postgres-riski-repository.js";
import { createRiskiHttpHandler } from "./http-handler.js";
// Assemble le repository PostgreSQL et le handler HTTP autour du contexte authentifié CORE.
export function createRiskiService({pool,getContext,verifyCsrf}={}){
 if(typeof getContext!=="function")throw new TypeError("QRI_CONTEXT_PROVIDER_REQUIRED");
// Résout l'utilisateur et son entreprise depuis la session CORE authentifiée.
 const getAuthenticatedActor=async()=>{const context=await getContext();const user=context?.user;if(!user?.id)throw new Error("QRI_AUTHENTICATED_ACTOR_REQUIRED");return {userId:user.id,companyId:user.companyId||user.company_id,active:user.active!==false};};
 const repository=createPostgresRiskiRepository({pool,getAuthenticatedActor});
 const handler=createRiskiHttpHandler({repository,getContext,verifyCsrf});
 return Object.freeze({repository,handler});
}
