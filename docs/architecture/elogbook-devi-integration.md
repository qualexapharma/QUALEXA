# Interconnexion E-Logbook / DEVI — QUALEXA

## Périmètre livré sur Local-dev

### Référentiel des produits DEVI
- Les événements et dossiers DEVI portent l'identifiant companyId issu de CORE.
- À chaque sauvegarde DEVI, le référentiel products est recalculé à partir des désignations saisies dans les événements et les déviations, avec association à l'entreprise.
- La clé fonctionnelle est l'entreprise et le nom de produit normalisé.
- Les lots et références de déviation sont calculés à partir des dossiers DEVI liés au produit ; aucune valeur de lot n'est créée par déduction.

### Consultation produit / lots / déviations
- Le nom du produit est rendu comme un lien visuel dans le registre des déviations.
- La fenêtre contextuelle regroupe les lots par produit et affiche toutes les références de déviation associées.
- Le clic sur une référence appelle directement la fenêtre de détail de la déviation.

### Pont E-Logbook vers DEVI
- Le pont src/integrations/elogbook-devi/bridge.js est en lecture seule.
- Il recherche les opérations E-Logbook correspondant au même produit, à l'un des lots de la déviation et à la même entreprise.
- Il retourne les enregistrements visibles ainsi que les événements d'audit liés par record_id et les événements de workflow liés par operation_id / entry_id.
- DEVI affiche ces informations et leur historique dans le dossier de déviation. Aucun enregistrement E-Logbook n'est modifié par DEVI.

## Habilitations
- Les accès aux modules sont enregistrés dans users.module_permissions via le formulaire d'administration CORE.
- L'administrateur global peut attribuer elogbook:access et devi:access.
- L'accès à DEVI est refusé si devi:access n'est pas attribué.
- L'accès à E-Logbook est refusé si un tableau explicite module_permissions existe et ne contient pas elogbook:access. Les comptes historiques sans ce champ conservent leur comportement E-Logbook existant.
- Le pont intermodules exige simultanément l'accès DEVI et E-Logbook, puis applique canSeeEntry du service d'habilitations E-Logbook à chaque opération. Le filtrage est limité à la même entreprise et aux enregistrements visibles par l'utilisateur.
- Le pont ne fournit aucune API d'écriture.

## Limites techniques à ne pas masquer
- Les données DEVI et E-Logbook restent stockées dans leurs espaces locaux historiques (qualexa.devi.local.v1 et elogbook_local_gmp_v3). Le pont effectue une lecture à la demande ; il ne crée pas encore une base de données transactionnelle partagée.
- Le prototype local s'appuie sur le navigateur. Les contrôles d'accès côté client ne constituent pas une frontière de sécurité serveur et ne suffisent pas à démontrer une conformité GxP / Data Integrity.
- Le contrôle d'accès DEVI est au niveau du module ; une matrice de permissions fonctionnelles DEVI par action devra être raccordée au CORE avant usage contrôlé.
- Le parcours navigateur complet, la séparation multi-entreprise et les tests de non-régression sur données réelles doivent être validés avant toute utilisation opérationnelle.
- Aucun déploiement, changement Neon ou changement Vercel n'est inclus.

## Tests automatisés
Le service d'interconnexion est couvert par tests/integrations/elogbook-devi-bridge.test.js pour :
- l'accès module explicite et le refus par défaut de DEVI ;
- l'agrégation produit/entreprise/lots ;
- l'association lot / références de déviation ;
- le refus d'accès si l'un des deux modules n'est pas autorisé ;
- le filtrage par visibilité E-Logbook et la récupération de la traçabilité.