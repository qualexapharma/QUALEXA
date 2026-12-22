# QUALEXA Q-LOGBOOK — état du module

## Mission
Gestion des opérations et registres qualité électroniques, équipements, référentiels, signatures/revues, audits, imports/exports et archives.

## État du code
- Le runtime historique Q-LOGBOOK reste la référence d'exécution active.
- Des extractions modulaires existent notamment pour le domaine équipements, les transitions d'opérations, les politiques de workflow, le catalogue d'opérations, les archives/restaurations, l'import CSV et les limites de service.
- Des tests unitaires couvrent certains services extraits.
- Les archives historiques doivent conserver leurs collections, compteurs, paramètres et compatibilité ascendante.

## Limites
L'extraction n'est pas une migration complète. La parité exhaustive entre les services extraits et tous les chemins historiques n'est pas démontrée. Le raccordement de tous les domaines et la recette navigateur/E2E restent à réaliser. Le runtime local navigateur ne constitue pas un audit trail inviolable ni une validation GMP.

## Priorités
1. Comparer les règles et permissions historiques à chaque service extrait.
2. Terminer les tests de non-régression et scénarios navigateur.
3. Raccorder progressivement les services après preuve de parité.
4. Vérifier import/export, sauvegarde/restauration et intégrité des archives.
5. Préparer la persistance serveur et l'audit contrôlé ultérieurement, sans toucher Neon pendant le gel.
