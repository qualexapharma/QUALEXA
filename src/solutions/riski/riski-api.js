import { createLocalRiskiApi } from "./riski-local-api.js";

// Q-RISKI reste en mode local de développement : aucune requête Neon/Vercel n'est émise.
// Le contrat des opérations reste identique afin de faciliter le raccordement API ultérieur.
export const createRiskiApi = () => createLocalRiskiApi();
