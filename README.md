# QUALEXA

Plateforme modulaire de solutions dédiées à la qualité pharmaceutique.

## Solutions
- QUALEXA E-LOGBOOK
- QUALEXA DEVI
- QUALEXA CAPA
- QUALEXA RISKI
- QUALEXA QA ACADEMY
- QUALEXA CLEAN

## Architecture
- `src/core/` : services transversaux et identité QUALEXA.
- `src/portal/` : portail central et catalogue des solutions.
- `src/solutions/` : six produits métier indépendants.
- `src/integrations/` : contrats d’échange entre solutions.
- `src/infrastructure/` : adaptateurs techniques.
- `public/` : ressources et styles partagés.
- `tests/` et `docs/` : vérification, spécifications et validation.

## État actuel
Le dépôt conserve l’application E-Logbook historique à la racine (`index.html`, `style.css`, `js/`). La nouvelle architecture globale est préparée en parallèle. Le point d’entrée historique reste actif jusqu’à validation documentée de la migration fonctionnelle.

## Version 9.31 — Phase A
Les paramètres de nettoyage sont centralisés par entreprise et structure. `cleaning_max_days = 0` désactive le critère temporel. Le tableau de bord et le contrôle des opérations partagent le calcul d’état de nettoyage. La validité du nettoyage majeur est calculée après vérification AQ. Les statuts maintenance/hors service sont appliqués dès la signature de réalisation ; les autres statuts après vérification AQ. La date de début du suivi nettoyage est saisissable à la création ou modification de l’équipement et lors de l’import CSV. Les opérations d’utilisation et de production sont bloquées lorsque le statut opérationnel l’exige. La modification AQ de la validité exige un motif, une confirmation par mot de passe et respecte le plafond configuré.

## Limites structurelles
Le mode local actuel repose sur le stockage du navigateur. Il ne constitue pas un système GMP validé, ne fournit pas d’horodatage serveur, de piste d’audit inviolable, de synchronisation centralisée ou de conformité Part 11. Neon, Vercel et tout déploiement restent hors périmètre du chantier local.

## Développement
```bash
npm test
```


### Comptes locaux — version 9.31
Un compte est temporairement bloqué pendant 15 minutes après cinq échecs de connexion consécutifs. L’administrateur global ou le modérateur de l’entreprise peut lever ce blocage. La désactivation/réactivation du compte reste une action distincte et auditée. Les événements de connexion sont tracés sans enregistrer les mots de passe.


### Archives locales — schéma v4
Les archives E-Logbook utilisent le schéma v4 et incluent les structures, registres supplémentaires, événements, paramètres et compteurs. L’import/export est réservé à l’administrateur. Un backup est téléchargé avant import ; les comptes global_admin sont conservés localement et refusés dans un fichier importé. Les mots de passe en clair ne sont jamais exportés. L’audit est fusionné sans écraser les événements existants.


### Stockage local et concurrence
Chaque sauvegarde locale incrémente `db_revision`. Une modification détectée dans un autre onglet bloque les écritures de cette fenêtre jusqu’au rechargement. En cas d’échec de quota/stockage, la dernière version persistée est restaurée. Le helper `commit(label, mutator)` fournit un point d’entrée transactionnel pour les mutations ; le stockage local reste toutefois non inviolable et ne fournit pas une garantie de transaction multi-utilisateur.

La chaîne SHA-256 d’audit est un mécanisme de détection d’altération, pas une protection inviolable : un utilisateur pouvant modifier le stockage local peut aussi recalculer la chaîne. La vérification ne remplace pas un journal serveur append-only ni une validation GMP.


### Pièces jointes
Les nouvelles pièces jointes (max. 1 Mo) sont stockées dans IndexedDB, séparément du JSON localStorage. Le registre conserve uniquement les métadonnées (identifiant, nom, type, taille, SHA-256 et date). Les anciennes pièces jointes data URL restent téléchargeables pendant la transition. Le stockage IndexedDB reste local au navigateur et n’est pas synchronisé entre postes.
