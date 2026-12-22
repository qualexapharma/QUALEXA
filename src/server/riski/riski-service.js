import { createPostgresRiskiRepository } from "./postgres-riski-repository.js";
import { createRiskiHttpHandler } from "./http-handler.js";
  // createRiskiService: explique le rôle de cette fonction et les données qu'elle traite.
export function createRiskiService({pool,getContext,verifyCsrf}={}){
 if(typeof getContext!=="function")throw new TypeError("QRI_CONTEXT_PROVIDER_REQUIRED");
  // getAuthenticatedActor: explique le rôle de cette fonction et les données qu'elle traite.
 const getAuthenticatedActor=async()=>{const context=await getContext();const user=context?.user;if(!user?.id)throw new Error("QRI_AUTHENTICATED_ACTOR_REQUIRED");return {userId:user.id,companyId:user.companyId||user.company_id,active:user.active!==false};};
 const repository=createPostgresRiskiRepository({pool,getAuthenticatedActor});
 const handler=createRiskiHttpHandler({repository,getContext,verifyCsrf});
 return Object.freeze({repository,handler});
}
