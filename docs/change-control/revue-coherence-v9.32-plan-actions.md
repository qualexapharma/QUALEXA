# Plan d'actions — Revue de cohérence Q-Logbook v9.32

**Version applicative : 9.33**  
**Branche : Local-dev**  
**Statut : mise en œuvre partielle — démonstration locale uniquement**

## Corrections intégrées en 9.33

| Réf. | Mesure appliquée | Fichiers principaux |
|---|---|---|
| 5 | Création/modification d'équipement réservée au modérateur entreprise et à l'administrateur ; retrait du vérificateur de structure. | `js/06-operations-workflow.js`, `equipment-domain.js` |
| 12 | Annulation avant signature réservée au déclarant ; après signature, réservée à l'AQ. Motif et confirmation par mot de passe conservés. | `operation-workflow-policy.js`, `js/06-operations-workflow.js` |
| 13 | Suppression logique d'une opération désactivée ; suppressions globales de registres/équipements bloquées. L'annulation tracée demeure le mécanisme métier. | `js/06-operations-workflow.js`, `js/09-users-permissions.js` |
| 19 | Import CSV d'opérations bloqué dans le parcours ordinaire ; réservé à une migration qualifiée sous protocole et rapport, parcours non encore disponible. | `js/10-csv-import.js` |
| 21 | Code équipement immuable après création ; règle d'unicité entreprise + code conservée. | `equipment-domain.js`, `js/06-operations-workflow.js` |

## Exigences nécessitant une architecture serveur

| Réf. | Exigence | Traitement requis |
|---|---|---|
| 1 | Comptes nominatifs, mots de passe robustes, changement initial, verrouillage paramétrable, expiration et verrouillage par inactivité | Authentification serveur, stockage de secrets avec hachage fort, politique configurable et session serveur. |
| 2 | Qualification hors GxP de la version locale et architecture serveur avant usage GxP | Maintenir la version locale comme démonstration/pilote hors usage GxP ; architecture serveur puis validation CSV avant tout usage GxP. |
| 3 | Audit trail append-only, ancrage serveur et alerte de rupture | Service serveur append-only, horodatage serveur, ancrage cryptographique externe et gestion des déviations. |
| 4 | Horodatage NTP UTC | Horloge serveur synchronisée ; stockage UTC et affichage ISO 8601 local. |
| 6 | Séparation complète des fonctions et des niveaux de vérification | Contrôles serveur, matrice d'habilitations consolidée et tests de séparation des tâches. |
| 7 | Séparation administrateur technique / métier et restauration à double approbation AQ | Modèle de rôles distinct et procédure de restauration à double contrôle. |
| 8 | Exécutant distinct du déclarant et saisie pour tiers justifiée | Champ métier dédié, signature nominative de l'exécutant et justification de saisie déléguée. |
| 9 | Signature électronique au sens Part 11 | Service de signature avec ré-authentification, signification explicite, lien durable et rendu PDF contrôlé ; le mécanisme local reste une démonstration. |
| 10–11 | Machine à états complète, retours, motifs de correction et versionnage | Harmoniser workflow principal et registres complémentaires ; formaliser transitions et tests. |
| 14–16 | Séparation statut opérationnel/propreté/validité, baseline nettoyage, paramètres et alertes | Refonte contrôlée du modèle de nettoyage ; analyse de risque et maîtrise des changements. La décision technique historique D-02 (zéro désactive le critère) n'est pas modifiée sans arbitrage formel. |
| 17–18 | Dé-doublonnage des activités, stock par mouvements, statuts et transferts | Analyse d'impact sur les données historiques et migration réversible ; aucun type ou registre historique supprimé dans cette phase. |
| 20 | Exports et restauration incluant pièces jointes et audit trail | Archive transactionnelle incluant IndexedDB, audit, vérification de complétude et tests de restauration documentés. |
| 22 | Contrôle documentaire | Faire approuver le plan, documenter auteur, approbateur, date d'effet et historique des versions. |

## Limites et précautions

- Le stockage navigateur reste modifiable localement ; l'audit SHA-256 local ne constitue pas une piste inviolable.
- Aucun usage GxP ne doit être revendiqué sur la base de la version locale.
- Aucune donnée historique ni aucun ancien module n'est supprimé dans cette mise à jour.
- Les colonnes « Décision » et « Commentaires » du fichier de revue sont vides dans l'export reçu. Les compteurs d'état ne permettent donc pas d'identifier le statut individuel de chaque ligne. Les corrections ci-dessus appliquent uniquement les mesures explicites sans présumer de l'arbitrage des autres points.
- La mise en œuvre complète nécessite une architecture serveur et une validation formelle ; les contrôles locaux ne remplacent pas ces prérequis.
