# QUALEXA Q-RISKI — état du module

## Périmètre confirmé
Q-RISKI est actuellement autonome et sert uniquement à générer et gérer des analyses de risques. Aucune intégration avec Q-DEVI, Q-CAPA, Q-CLEAN, Q-LOGBOOK, Q-ACADEMIE ou Q-NETWORK n'est incluse dans cette phase.

Méthodes disponibles : AMDEC simple et AMDEC développée.

## Fonctionnalités développées jusqu'à V1.22
- Gestion des dossiers, recherche, numérotation, statuts et archivage.
- AMDEC simple : modes de défaillance, causes, effets, cotations S/O/D et NPR.
- AMDEC développée : mesures existantes, justifications, actions, preuves, efficacité et risque résiduel.
- Rapport imprimable / PDF.
- Matrice 5 × 5 et critères d'acceptabilité configurables.
- Workflow de revue, approbation et clôture.
- Tableau de bord, filtres et gouvernance.
- Calcul des échéances de réexamen, checklist, validation, suivi des actions.
- Historique des événements et décisions de réexamen.
- V1.20 : planification du prochain réexamen à partir d'un intervalle choisi (1 à 3 650 jours), enregistré avec la conclusion et les confirmations.
- V1.21 : indicateurs de gouvernance distinguant les analyses en retard, à réexaminer aujourd'hui, planifiées, non planifiées et non applicables.
- V1.22 : export CSV du portefeuille chargé, avec données d'analyse, risques, cotations, actions, échéances et dernier réexamen.

## Mode de développement local
Pour la phase actuelle, le client `riski-api.js` utilise l'adaptateur `riski-local-api.js`. Les analyses et opérations gérées par cet adaptateur sont conservées dans le stockage du navigateur. Les données ne sont pas partagées entre utilisateurs ou navigateurs. Les routes serveur et repositories PostgreSQL restent présents comme travaux préparatoires, mais ne sont pas la source utilisée par ce mode local.

## Limites
La migration `20261222_qriski_reviews_v117.sql` n'a pas été appliquée à Neon. Le raccordement du serveur API authentifié n'est pas actif. Les fonctions locales ne doivent pas être assimilées à une persistance centralisée, un audit inviolable ou une validation GMP. Les versions V1.20 à V1.22 sont implémentées dans le mode local de développement; elles ne sont pas encore raccordées à une persistance multi-utilisateur.

## Règles métier
- NPR = Gravité × Occurrence × Détectabilité.
- Cotations entières de 1 à 5.
- Aucun seuil d'acceptabilité arbitraire : les bandes NPR doivent être définies et approuvées par l'organisation.
- Une action réalisée ne réduit jamais automatiquement le risque.
- Une cotation résiduelle doit être justifiée et fondée sur des mesures effectivement réalisées/vérifiées.
