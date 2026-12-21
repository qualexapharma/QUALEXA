# QUALEXA CORE — administration centrale
**Contrat V1.0.0 — 21 décembre 2026**

## Gouvernance
- Le compte QUALEXA est unique et indépendant des modules.
- Seul un compte portant le rôle CORE `global_admin` peut créer, modifier, activer, suspendre ou désactiver les comptes.
- L'administrateur global gère les organisations, structures, rôles et accès aux modules.
- Aucun module ne crée un compte. Une fiche de personne NETWORK ne crée pas d'identité et ne donne aucun accès.
- L'utilisateur personnalise uniquement les champs de profil autorisés par CORE dans « Mon compte ».

## Service métier
`admin-service.js` expose les fonctions suivantes :
- Comptes : liste paginée, création, modification, changement de statut et consultation de l'audit.
- Organisations : liste, création et modification.
- Structures : liste, création et activation/désactivation.
- Rôles : lecture du catalogue des rôles autorisés.
- Habilitations : attribution explicite des modules QUALEXA.

La création de compte ne reçoit jamais de mot de passe en clair. Le repository doit créer une invitation ou un mécanisme d'activation sécurisé, puis déléguer la définition du secret au parcours d'authentification CORE.

## Contrat d'infrastructure obligatoire
Le repository injecté doit implémenter les 13 méthodes vérifiées au démarrage. Il doit :
1. Utiliser une session serveur vérifiée ; `actorId` fourni par le service est un contexte de traçabilité, pas une preuve d'autorisation.
2. Revérifier `global_admin` et les autorisations sur chaque opération.
3. Générer les identifiants et références côté serveur.
4. Vérifier l'existence et l'état de l'organisation et de la structure avant l'affectation d'un compte.
5. Refuser l'auto-attribution de privilèges, l'élévation implicite de rôles et les changements de statut du compte administrateur courant.
6. Écrire un événement d'audit immuable pour chaque création, modification, changement de statut et habilitation.
7. Garantir l'atomicité entre l'écriture métier et l'audit.
8. Retourner les secrets, mots de passe, tokens d'invitation et données sensibles uniquement par les flux dédiés, jamais dans les listes de comptes.

## Limite d'intégration
Ce contrat ne crée pas à lui seul un serveur, une base de données, une invitation, ni une session authentifiée. Aucun repository d'administration CORE persistant n'est raccordé à ce jour. Le tableau d'administration historique E-Logbook fonctionne en mode local de développement et ne constitue pas une administration CORE centralisée exploitable en production. Le service présent refuse donc de démarrer sans repository complet et n'utilise aucun stockage local de substitution.

## Accès aux modules
Les identifiants autorisés sont : `elogbook`, `devi`, `capa`, `riski`, `clean`, `qa-academy`, `network`. Les droits métier détaillés restent gérés par les rôles et services de chaque module ; l'accès au module n'accorde pas automatiquement un rôle métier.
