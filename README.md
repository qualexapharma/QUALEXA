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
- `src/integrations/` : contrats d'échange entre solutions.
- `src/infrastructure/` : adaptateurs techniques.
- `public/` : ressources et styles partagés.
- `tests/` et `docs/` : vérification, spécifications et validation.

## État actuel
Le dépôt conserve l'application E-Logbook historique à la racine (`index.html`, `style.css`, `js/`). La nouvelle architecture globale est préparée en parallèle. Le point d'entrée historique reste actif jusqu'à validation documentée de la migration fonctionnelle.

## Développement
```bash
npm test
```

Le mode local actuel n'est pas une authentification centralisée, une synchronisation cloud ni un système GMP validé. Neon, Vercel et tout déploiement sont hors périmètre de cette phase.
