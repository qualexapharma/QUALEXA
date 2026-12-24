# QUALEXA Q-INSPECT — socle initial du module

## Mission

Q-INSPECT prépare la gestion des check-lists d'audit qualité et d'inspection inopinée. Le module doit permettre de créer les modèles, réaliser les contrôles, conserver les preuves, retrouver les dossiers et tracer les opérations.

## Périmètre confirmé à ce stade

- Deux activités distinctes : **Audit** et **Inspection inopinée**.
- Deux modes de modèle : **Standard** (colonnes et chapitres prédéfinis) et **Free** (colonnes et chapitres configurables).
- Une définition de colonnes unique au niveau de la check-list. Tous les chapitres réutilisent exactement les mêmes colonnes.
- Numérotation distincte par type : AUD-AAAA-0001 et INS-AAAA-0001 (format provisoire à confirmer).
- Traçabilité des modèles et des réalisations.
- Copie figée du modèle et de sa version dans chaque réalisation pour préserver l'historique.

## Socle technique ajouté

Le service src/solutions/inspect/services/checklist-domain.js contient les validations métier indépendantes de l'interface : types, modes, colonnes, chapitres, points de contrôle, réponses, références, instantanés de modèle et événements de traçabilité. Des tests ciblés vérifient ces règles.

## Points volontairement en attente

Les check-lists réelles d'inspection inopinée seront fournies par le responsable métier avant de définir les modèles Standard, leurs chapitres, leurs colonnes et les critères de réponse. Aucun contenu de contrôle n'est inventé dans cette phase.

Les écrans, droits détaillés, statuts de workflow, signatures, rapports, pièces jointes, règles de clôture, stockage partagé et numérotation transactionnelle serveur restent à spécifier et développer.

## Règles d'intégrité à respecter

1. Une modification d'un modèle ne modifie jamais une réalisation déjà créée.
2. Une version publiée d'un modèle doit être conservée et référencée par chaque réalisation.
3. Les séquences Audit et Inspection sont indépendantes.
4. Le numéro officiel doit être attribué par un service serveur transactionnel ; le formatage côté navigateur ne suffit pas à garantir l'unicité.
5. La piste de traçabilité doit être persistée dans un stockage contrôlé côté serveur avant tout usage réglementé. Un journal local navigateur n'est pas une piste d'audit inviolable.
6. Les fonctions développées localement ne constituent pas, à elles seules, une validation GMP/GxP ou une conformité 21 CFR Part 11.

## Prochaine entrée métier attendue

Les exemples de check-lists d'inspection inopinée permettront de construire les premiers modèles Standard, de confirmer les colonnes, les chapitres, les réponses attendues et les règles de notation. Le mode Free sera ensuite aligné sur les mêmes règles communes.

## Modèle initial : inspection inopinée des locaux de production

Le modèle Standard « Inspection inopinée — Locaux de production » reprend les rubriques présentes dans le document métier transmis :

1. État général.
2. Matière.
3. Matériel, équipement de mesure et de process.
4. Main d’œuvre.
5. Méthode (rubrique présente comme titre, sans consigne détaillée dans le document).
6. Méthode / Nettoyage.
7. Stockage.
8. Méthode / documentation.

Les colonnes communes reprises sont : N° de l'écart, Consigne, Constat, Actions, Responsable d’action, Deadline et Écart levé (Oui/Non). Les champs d'en-tête sont la date d'inspection, la locale, l'emplacement et l'état du local (en activité, en cours de nettoyage ou hors service).

Le modèle est préchargé dans l'écran de réalisation. Les consignes sont reprises du document fourni, y compris les formulations et la numérotation source. La rubrique « Méthode » est conservée vide, car aucune consigne exploitable n'y figure dans le fichier.

## État du prototype d'interface

L'écran autonome est accessible depuis la carte Q-INSPECT de la page d'accueil, dans `src/solutions/inspect/index.html`. Il comprend une vue générale, une création de réalisation, un registre filtrable, une fiche détaillée et une bibliothèque des modèles. Les réalisations du prototype sont conservées dans le stockage local du navigateur courant.

**Limite importante :** ce stockage local et la numérotation locale ne garantissent ni partage multi-utilisateur, ni unicité transactionnelle, ni piste d'audit réglementaire. Le prototype ne doit pas être utilisé comme système GMP/GxP de production. La persistance serveur, les droits, les signatures, les pièces jointes, la gestion contrôlée des versions et la validation restent à réaliser.
