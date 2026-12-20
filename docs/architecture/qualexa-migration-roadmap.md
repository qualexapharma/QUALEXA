# Feuille de route — migration vers l'architecture globale

## Gate 0 — Architecture et référence
- [x] Arborescence globale présente.
- [x] Catalogue des six solutions défini.
- [x] Contrat générique d'événement défini.
- [x] Point d'entrée modulaire préparé sans raccordement à l'entrée historique.
- [ ] Valider les conventions et les responsabilités des domaines.

## Gate 1 — Core commun
- [ ] Modèle utilisateur et cycle de vie des comptes.
- [ ] Authentification locale interne et politique de mot de passe.
- [ ] Autorisations par solution, société, structure et action.
- [ ] Gestion sociétés/structures.
- [ ] Audit et signatures avec exigences de sécurité définies.
- [ ] Notifications et gestion documentaire.

## Gate 2 — Migration E-Logbook
- [ ] Comparaison exhaustive des fonctions historiques et nouvelles.
- [ ] Équipements et référentiels.
- [ ] Registre principal et workflow complet.
- [ ] Registres complémentaires.
- [ ] Audit, signatures, utilisateurs et habilitations.
- [ ] Paramètres, imports, exports, archives et restauration.
- [ ] Tests unitaires, intégration, navigateur et non-régression.
- [ ] Validation formelle et basculement réversible.

## Gate 3 — Solutions supplémentaires
- [ ] DEVI.
- [ ] CAPA.
- [ ] RISKI.
- [ ] QA Academy.
- [ ] CLEAN.

## Gate 4 — Intégrations et infrastructure distribuée
- [ ] Contrats détaillés et tests contractuels.
- [ ] Persistance centralisée indépendante du fournisseur d'identité.
- [ ] Synchronisation multi-postes et résolution de conflits.
- [ ] Sauvegarde/restauration et observabilité.
- [ ] Qualification/validation selon l'usage prévu.

## Contraintes non négociables
- Branche de travail : `Local-dev`.
- Sources historiques conservées jusqu'à validation et autorisation explicite.
- Aucune modification Neon/Vercel et aucun déploiement pendant cette phase.
- Ne jamais qualifier le système de GMP-validé sur la seule base de tests techniques.

 
## Avancement — persistance locale (20 décembre 2026)
- [x] Adapter localStorage et lecture des clés v1/v2/v3 présents.
- [x] Aligner les paramètres de validité de nettoyage sur la structure historique `cleaning_max_days`.
- [x] Aligner l'incrément de `db_revision` sur la sauvegarde historique.
- [x] Restaurer les données en mémoire après échec d'écriture.
- [x] Ajouter les tests unitaires de migration et de rollback.
- [ ] Confirmer le résultat CI du commit `41fdaba673e48ce582bae954c8a1c104e7107d19` et du commit de tests `3775cfdbbde13f98280735e1b472fe75536a4e95`.
- [ ] Vérifier les scénarios de migration sur des copies représentatives de données historiques.
- [ ] Comparer exhaustivement le comportement de l'adaptateur au runtime legacy.
- [ ] Raccorder après validation, puis exécuter les tests navigateur.

**Statut : en cours — extraction et corrections de parité réalisées, intégration et validation non réalisées.**

- [x] CI du commit `6246beb8a5658c82116df18eceb45e9c3f43d3f6` : run `50599930006`, 66/66 tests réussis.

 
## Avancement — authentification locale (20 décembre 2026)
- [x] Extraire la décision d'authentification locale dans un service indépendant.
- [x] Conserver un fallback lorsque les scripts historiques sont chargés sans bootstrap ES module.
- [x] Couvrir les tentatives erronées, le verrouillage de cinq tentatives, l'expiration et la réinitialisation.
- [x] CI du commit `8333667dc39bfe03645ffb08766782f88a9e7453` : run `50600025256`, 72/72 tests réussis.
- [ ] Examiner et migrer le stockage des mots de passe sans invalider les comptes existants.
- [ ] Extraire la gestion des sessions et du cycle de vie des comptes.
- [ ] Migrer les fonctions utilisateurs, sociétés et structures.
- [ ] Valider les parcours d'authentification dans le navigateur et les contrôles de sécurité.

**Statut : extraction initiale vérifiée ; authentification complète non finalisée.**

 
## Avancement — habilitations (20 décembre 2026)
- [x] Comparer le service d'habilitations aux règles historiques.
- [x] Corriger les écarts de périmètre et de suppression logique.
- [x] Raccorder le service modulaire au runtime historique avec fallback.
- [x] CI du commit `11acde51fd97dd8f0d0f4ad9b72798243c64634f` : run `50600132486`, 77/77 tests réussis.
- [ ] Extraire les services de gestion des utilisateurs, sociétés et structures.
- [ ] Tester les parcours de gestion et les droits dans le navigateur.
- [ ] Valider les accès par rôle, société et structure sur scénarios représentatifs.

**Statut : service d'habilitations raccordé et tests Node réussis ; domaine Core non finalisé.**


## Avancement — clôture des extractions initiales

- [x] Service organisations raccordé aux créations et changements d'état des entreprises/structures.
- [x] Service archives raccordé aux exports et restaurations locales ; compatibilité historique v3/v4 couverte.
- [x] Service équipements raccordé à la validation et à la construction des enregistrements.
- [x] Service de création d'audit raccordé ; chaîne SHA-256 historique conservée.
- [x] Politique workflow raccordée aux principaux contrôles de signature et de revue.
- [x] CI commit `1c89240b486ab22cb1f3ab3293a0706d35cff794` : 94 tests réussis, aucun échec.

### À poursuivre avant de considérer la migration complète
- [ ] Tests navigateur/E2E des parcours entreprise, structure, équipement, archive et workflow.
- [ ] Parité exhaustive de tous les chemins métier et des rôles.
- [ ] Extraction des écritures et effets secondaires des opérations/workflow.
- [ ] Audit de sécurité des mots de passe, signatures et sessions.
- [ ] Validation de la restauration sur copies représentatives de données historiques.
- [ ] Validation GMP documentée (risques, exigences, traçabilité, IQ/OQ/PQ).
- [ ] Retrait des fallbacks legacy uniquement après validation formelle.
