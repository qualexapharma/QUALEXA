# QUALEXA CORE — état du module

## Mission
CORE est l'autorité centrale pour les comptes, l'identité, les organisations, les structures, les rôles, les habilitations, les profils, les notifications, la messagerie privée et les services transversaux d'audit/signature/documentation.

Aucun module métier ne crée de compte. Les fiches de personnes Q-NETWORK ne sont pas des identités et ne donnent aucun accès.

## Éléments présents dans le dépôt
- Catalogue d'accès aux modules : `elogbook`, `devi`, `capa`, `riski`, `clean`, `qa-academy`, `network`.
- Services métier CORE pour administration, personnes/profils et permissions.
- Contrats et implémentations PostgreSQL côté serveur pour certaines capacités d'administration et de personnes.
- Interfaces d'administration et espace personnel en cours de raccordement.
- Audit, notifications et signatures sous forme de services et de contrats transversaux.

## Limites actuelles
Les handlers et repositories serveur présents ne suffisent pas à rendre le backend opérationnel : il faut les monter dans un serveur HTTP authentifié, fournir la session CORE vérifiée, le contrôle CSRF, le pool PostgreSQL, le mécanisme d'invitation et les services de stockage/notifications requis. Les migrations versionnées ne sont pas appliquées pendant le gel actuel de Neon. L'administration ne doit donc pas être présentée comme une gestion centralisée en production.

## Sécurité et règles
- Les droits sont vérifiés côté serveur à chaque opération; les rôles transmis par le navigateur ne sont jamais une preuve d'identité.
- Les changements d'administration doivent être transactionnels et audités.
- L'accès à un module ne confère pas automatiquement les permissions métier de ce module.
- Les données personnelles et les messages privés sont cloisonnés par utilisateur et entreprise.

## Suite
Finaliser le serveur authentifié, le parcours d'invitation/activation, les migrations après autorisation, les tests inter-entreprises, les contrôles CSRF et la recette navigateur.
