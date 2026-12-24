# QUALEXA — architecture modulaire

Cette arborescence contient les fondations de l'architecture modulaire QUALEXA et les premières extractions depuis les runtimes historiques. Elle est conçue pour accueillir un catalogue évolutif d'applications indépendantes et interconnectables. Le nombre et la liste des applications ne sont pas figés.

## Couches

- `core/` : identité, comptes, permissions, organisations, structures et services transversaux.
- `portal/` : catalogue dynamique, navigation et vues transversales.
- `solutions/` : code métier propre à chaque application ou domaine.
- `integrations/` : contrats versionnés et échanges entre applications.
- `infrastructure/` : adaptateurs techniques, stockage, sauvegarde et synchronisation.
- `public/` : ressources et styles partagés.
- `tests/` et `docs/` : vérification, spécifications et validation.

## État de migration

Les fondations globales et plusieurs extractions préliminaires sont présentes. Les runtimes historiques restent actifs lorsqu'ils constituent encore la référence fonctionnelle. Les extractions ne sont pas automatiquement équivalentes aux comportements historiques : leur parité doit être démontrée par comparaison et tests.

Les fichiers `.gitkeep` maintiennent les répertoires encore vides. Un répertoire, un contrat, un repository ou une interface de service ne signifie pas que la fonctionnalité métier est migrée ou activée.

## Règles

- Aucun ancien fichier ou runtime Q-LOGBOOK ne sera supprimé, déplacé ou débranché avant migration, comparaison, tests et validation explicite.
- Le catalogue du portail est gouverné par le registre applicatif ; les entrées planifiées ou non raccordées ne doivent pas être présentées comme ouvrables.
- Les comptes et habilitations restent sous le contrôle de QUALEXA CORE ; aucun fournisseur cloud ne doit imposer un système d'identité alternatif.
- Les intégrations ne doivent pas contourner les contrats, les permissions ni la traçabilité des applications propriétaires.
- Neon, Vercel, les migrations distantes et le déploiement restent hors périmètre de cette phase, sauf autorisation explicite.