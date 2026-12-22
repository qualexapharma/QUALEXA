# Documentation des modules QUALEXA

Cette documentation décrit l'état réel du code sur la branche `Local-dev`. Elle distingue les fonctions présentes, les fonctions locales de développement et les raccordements qui restent à réaliser. Elle ne constitue pas une preuve de validation GMP/GxP.

| Domaine | Document | État synthétique |
|---|---|---|
| CORE | [core.md](./core.md) | Services transversaux et contrats serveur; raccordements réels incomplets |
| Q-LOGBOOK | [elogbook.md](./elogbook.md) | Runtime historique actif; extraction modulaire progressive |
| Q-DEVI | [devi.md](./devi.md) | Prototype métier local riche; persistance et autorisations serveur à raccorder |
| Q-CAPA | [capa.md](./capa.md) | Structure de module préparée; fonctions métier complètes à développer |
| Q-CLEAN | [clean.md](./clean.md) | Structure de module préparée; runtime historique reste référence |
| Q-RISKI | [riski.md](./riski.md) | AMDEC simple/développée; mode local navigateur pendant la phase de développement |
| Q-ACADEMIE | [qa-academy.md](./qa-academy.md) | Catalogue de parcours, leçons, quiz et exercices en local |
| Q-NETWORK | [network.md](./network.md) | Application et contrats de service; données et intégration à qualifier |

## Règles communes de développement

- Branche de travail : `Local-dev`.
- Chaque fonction ajoutée ou modifiée doit être précédée d'un commentaire français décrivant son rôle, ses entrées/préconditions et son résultat/effet.
- Les modules réutilisent l'identité, les comptes et les habilitations de QUALEXA CORE; ils ne créent pas de comptes autonomes.
- Les intégrations intermodules sont réalisées uniquement sur la base de contrats explicites et de tests contractuels.
- Aucun changement Neon, Vercel ni déploiement pendant la phase locale, sauf autorisation explicite.
- Une fonctionnalité n'est dite opérationnelle que si son interface, ses services, sa persistance, ses contrôles d'accès et ses tests sont effectivement raccordés.
- Ne pas revendiquer de conformité ou de validation GMP/GxP/Part 11 sans processus de validation documenté et preuves appropriées.
