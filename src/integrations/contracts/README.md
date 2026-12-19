# Contrats d'intégration QUALEXA

Les solutions ne s'appellent pas directement et ne partagent pas leurs modèles internes. Tout échange passe par un contrat versionné.

## Règles minimales
- Identifiant d'événement unique (`eventId`).
- Type stable et version explicite (`eventType`, `schemaVersion`).
- Solution émettrice et date UTC (`source`, `occurredAt`).
- Référence métier et contexte société/structure lorsque pertinent.
- Données minimales nécessaires ; aucune donnée personnelle non requise.
- Idempotence à la réception, journalisation et gestion des erreurs.
- Les événements ne remplacent jamais les enregistrements qualité faisant autorité dans leur solution d'origine.

Les contrats concrets seront ajoutés au fur et à mesure des intégrations autorisées.
