# Documentation des domaines et applications QUALEXA

Cette documentation décrit l'état du code sur la branche `Local-dev`. Elle distingue les fonctions effectivement présentes, les modes locaux de développement, les contrats préparatoires et les raccordements restant à réaliser. Elle ne constitue pas une preuve de validation GMP/GxP.

Le catalogue QUALEXA est volontairement évolutif : ce tableau présente les fiches actuellement documentées, sans fixer le nombre ni la liste définitive des applications.

| Domaine / application | Document | État synthétique |
|---|---|---|
| CORE | [core.md](./core.md) | Services transversaux et contrats serveur ; raccordements réels incomplets |
| Q-LOGBOOK | [elogbook.md](./elogbook.md) | Runtime historique actif ; extraction modulaire progressive |
| Q-DEVI | [devi.md](./devi.md) | Prototype métier local ; persistance et autorisations serveur à raccorder |
| Q-CAPA | [capa.md](./capa.md) | Structure de module préparée ; fonctions métier à développer/raccorder |
| Q-CLEAN | [clean.md](./clean.md) | Structure de module préparée ; runtime historique reste référence |
| Q-RISKI | [riski.md](./riski.md) | AMDEC simple/développée ; mode local navigateur pendant la phase actuelle |
| Q-ACADEMIE | [qa-academy.md](./qa-academy.md) | Catalogue pédagogique, leçons, quiz et exercices en local |
| Q-NETWORK | [network.md](./network.md) | Application et contrats de service ; données et intégration à qualifier |

De nouvelles fiches peuvent être ajoutées à mesure que de nouvelles applications ou capacités sont créées. La présence ou l'absence d'une ligne dans ce tableau ne limite pas le périmètre futur de QUALEXA.

## Règles communes de développement

- Branche de travail documentée : `Local-dev`.
- Chaque fonction ajoutée ou modifiée doit être précédée d'un commentaire français décrivant son rôle, ses entrées/préconditions et son résultat/effet.
- Les applications réutilisent l'identité, les comptes et les habilitations de QUALEXA CORE ; elles ne créent pas de comptes autonomes.
- Les intégrations interapplications reposent sur des contrats explicites, versionnés et testés.
- Aucun changement Neon, Vercel, migration distante ni déploiement pendant la phase locale, sauf autorisation explicite.
- Une fonctionnalité n'est dite opérationnelle que si son interface, ses services, sa persistance, ses contrôles d'accès et ses tests sont effectivement raccordés.
- Les statuts « présent », « prototype local », « contrat préparatoire », « planifié » et « opérationnel » ne sont pas interchangeables.
- Ne pas revendiquer de conformité ou de validation GMP/GxP/Part 11 sans processus de validation documenté et preuves appropriées.

## Q-INSPECT

- **État :** prototype initial intégré au portail.
- **Périmètre :** modèles de check-lists, audits, inspections inopinées, registre et suivi des constats.
- **Documentation :** [Q-INSPECT](inspect.md).
- **Limite :** stockage local de développement ; aucune revendication de conformité GMP ou de validation informatique.
