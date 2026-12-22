# Standard de commentaires du code QUALEXA

## Règle obligatoire
Chaque fonction doit être précédée immédiatement d'un commentaire en français, placé au-dessus de sa déclaration. La règle s'applique à tous les dépôts et modules QUALEXA : portail, CORE, Q-LOGBOOK, Q-DEVI, Q-CAPA, Q-CLEAN, Q-RISKI, Q-ACADEMIE et Q-NETWORK.

## Contenu minimal
Le commentaire décrit :
1. Le rôle métier ou technique de la fonction.
2. Les paramètres importants et les préconditions.
3. La valeur retournée ou l'effet produit.
4. Les contrôles de droits, de sécurité, de validation ou de traçabilité lorsqu'ils existent.

Pour une fonction simple, une phrase précise suffit. Pour une fonction sensible, utiliser un bloc JSDoc avec `@param`, `@returns` et les erreurs significatives.

## Exemples
```js
// Calcule le NPR à partir des cotations entières S, O et D comprises entre 1 et 5.
export function calculateNpr({ severity, occurrence, detectability }) {
  return severity * occurrence * detectability;
}

/**
 * Charge les analyses accessibles à l'utilisateur connecté.
 * @param {{status?: string, method?: string, query?: string}} filters Critères facultatifs.
 * @returns {Promise<Array>} Dossiers appartenant à l'entreprise de l'acteur authentifié.
 */
async function listAnalyses(filters = {}) {
  // ...
}
```

## Règles complémentaires
- Ne pas commenter l'évidence syntaxique ; expliquer l'intention et les règles métier.
- Ne pas laisser de commentaire générique du type « fonction utilitaire ».
- Mettre à jour le commentaire lorsqu'une fonction change de comportement.
- Les callbacks anonymes complexes doivent être extraits en fonctions nommées et documentées.
- Les fonctions de test doivent également expliquer le comportement testé.

## Déploiement de la règle
La règle est appliquée immédiatement aux nouveaux développements Q-RISKI. L'audit et l'annotation des fichiers historiques sont réalisés progressivement par module. Aucun changement de base de données ou déploiement Vercel n'est requis pour cette documentation.
