# QUALEXA Q-NETWORK — Espace de relations professionnelles

## Décision produit

QUALEXA Q-NETWORK est un réseau professionnel de mise en relation, pas un réseau social.
Aucun mécanisme d'amis, d'abonnement, de suivi, de fil social ou de popularité n'est prévu.

Chaque profil QUALEXA peut composer son propre **Espace de relations** en sélectionnant au maximum dix autres profils déjà présents dans QUALEXA. La sélection est personnelle : elle exprime les profils que le titulaire souhaite retrouver et visualiser dans son espace. Elle ne crée pas automatiquement une relation réciproque et ne modifie pas l'espace de l'autre profil.

## Expérience utilisateur

1. Depuis Q-NETWORK, ouvrir « Espace de relations ».
2. Accéder à une visualisation 2D plein écran, inspirée d'une cartographie neuronale.
3. Le profil courant est le nœud central.
4. Les profils sélectionnés sont des nœuds distincts reliés au centre par des lignes lumineuses.
5. Chaque nœud affiche une identité professionnelle minimale issue du profil QUALEXA : nom, fonction/spécialité et organisation lorsqu'elles sont disponibles.
6. Sélectionner un nœud ouvre sa fiche professionnelle existante.
7. Un panneau latéral permet de rechercher un profil existant dans l'annuaire Q-NETWORK, de l'ajouter ou de le retirer.
8. Le compteur indique le nombre de profils sélectionnés sur dix. Lorsque dix profils sont présents, l'ajout est désactivé jusqu'au retrait d'un profil.
9. Un espace vide présente une invitation à rechercher le premier profil, sans créer de nœuds fictifs.

## Règles métier

- Maximum strict : 10 profils distincts par espace personnel.
- Le profil courant ne peut pas être ajouté à son propre espace.
- Seuls les profils déjà existants et consultables dans QUALEXA peuvent être sélectionnés.
- Une sélection est unidirectionnelle et privée par défaut : elle ne signifie ni acceptation, ni amitié, ni abonnement, ni suivi.
- Un profil sélectionné ne reçoit pas automatiquement une notification et ne voit pas qui l'a sélectionné.
- Ajouter ou retirer un profil ne modifie jamais le profil source ni les données d'un autre utilisateur.
- Les identifiants de profil sont validés côté serveur ; le plafond de dix est impérativement appliqué côté serveur, même si l'interface le contrôle également.
- L'ordre et la position des nœuds sont des paramètres de présentation de l'espace personnel, pas une mesure de proximité, de valeur ou d'influence.
- Aucun profil ou lien de démonstration ne doit être inventé en production.

## Modèle métier proposé

### RelationSpaceEntry
- `ownerProfileId` : profil propriétaire de l'espace, déterminé par la session CORE côté serveur.
- `targetProfileId` : profil QUALEXA sélectionné.
- `createdAt` : date d'ajout.
- `positionX`, `positionY` : coordonnées facultatives de présentation, dans un repère normalisé.
- Contrainte unique : (`ownerProfileId`, `targetProfileId`).
- Contrainte : au plus dix entrées actives par propriétaire.
- Contrainte : ownerProfileId différent de targetProfileId.

L'identité du propriétaire ne doit jamais être acceptée depuis le navigateur comme autorité. Le serveur la déduit du contexte authentifié CORE.

## Contrat applicatif attendu

Service injecté : `QUALEXA_NETWORK_SERVICES.relationSpace`.

- `list()` : retourne les profils sélectionnés par le profil courant, avec les champs d'affichage nécessaires.
- `add({ profileId })` : ajoute un profil existant ; le serveur vérifie l'existence, l'accès, l'absence de doublon et le plafond de dix.
- `remove({ profileId })` : retire une entrée de l'espace du profil courant.
- `updateLayout({ positions })` : facultatif, persiste les coordonnées de présentation sans changer les relations métier.

Erreurs métier stables attendues :
- `NETWORK_RELATION_SPACE_LIMIT_REACHED`
- `NETWORK_RELATION_SPACE_PROFILE_NOT_FOUND`
- `NETWORK_RELATION_SPACE_SELF_SELECTION`
- `NETWORK_RELATION_SPACE_DUPLICATE`
- `NETWORK_RELATION_SPACE_ENTRY_NOT_FOUND`

Ce contrat ne doit pas être considéré comme raccordé tant que le service persistant réel n'est pas fourni. Aucun stockage local, jeu de données fictif ou repli en mémoire ne sera utilisé.

## Visualisation 2D

- Rendu vectoriel SVG, pour conserver netteté, accessibilité et adaptation à la taille de l'écran.
- Nœud central distinct et jusqu'à dix nœuds périphériques.
- Liens courbes ou radiaux avec halo discret, points lumineux et mouvement lent.
- Disposition déterministe et stable ; les nœuds ne doivent pas se déplacer aléatoirement à chaque rendu.
- Zoom, déplacement du plan et recentrage ; commandes clavier accessibles.
- Le clic/tap sur un nœud ouvre la fiche du profil.
- Réduction ou suppression des animations lorsque `prefers-reduced-motion: reduce` est actif.
- Modes clair et sombre hérités du thème Q-NETWORK.
- Sur mobile, la carte reste manipulable et le panneau de sélection devient un tiroir adapté.

## Hors périmètre explicite

- Amis, abonnés, abonnements et suivi.
- Demande d'acceptation réciproque.
- Publication, fil d'actualité, réactions et commentaires.
- Classement, score, influence ou recommandation automatique.
- Notification du profil sélectionné.
- Création de profils depuis cet espace.

## Ordre de réalisation

1. Valider le service persistant et ses règles d'accès avec l'architecture CORE/NETWORK.
2. Implémenter l'adaptateur applicatif et ses tests.
3. Ajouter la page « Espace de relations » et la recherche de profils existants.
4. Implémenter la carte neuronale SVG et les interactions.
5. Tester le plafond de dix, les doublons, l'auto-sélection, l'accès concurrent et les états de service indisponible.
6. Vérifier les thèmes clair/sombre, le clavier, le mobile et reduced motion.

**État de développement :** spécification enregistrée ; moteur de disposition radiale SVG, adaptateur strict, tests unitaires et première interface Q-NETWORK intégrés sur `Local-dev`. Le raccordement du service persistant reste à réaliser : l'écran affiche explicitement son indisponibilité tant que `QUALEXA_NETWORK_SERVICES.relationSpace` n'est pas fourni. Aucun lien n'est créé localement et aucune donnée fictive n'est affichée.
