# Architecture migration status

## Operating rule
The historical Q-Logbook remains the production entry point until each equivalent module is implemented, connected, regression-tested and documented. No historical file, storage key or feature is removed during migration.

## Modular foundation
- `src/core/shared-components/result.js`: common service result contract.
- `src/integrations/shared-events/event-bus.js`: isolated in-memory event bus.
- `src/portal/applications/solution-registry.js`: catalogue of the six QUALEXA solutions.
- `src/solutions/elogbook/services/legacy-boundary.js`: explicit compatibility boundary to the historical app.

## Migration gates
1. Inventory the legacy feature, storage schema, scripts and user-visible flows.
2. Implement its modular equivalent without deleting or changing the legacy implementation.
3. Add unit and regression tests, including historical data fixtures.
4. Connect the new UI behind an explicit feature switch; keep legacy as fallback.
5. Validate permissions, signatures, audit trail, imports/exports and recovery.
6. Record evidence and approve the cutover before changing the application entry point.

## Current status
The modular foundation and boundary contracts are in place. The Q-Logbook business workflows have not yet been fully ported; therefore the legacy entry point intentionally remains active. DEVI, CAPA, RISKI, QA Academy and CLEAN remain catalogue-only until implemented and tested.

## Local validation
Run `npm test` from the repository root. Neon and Vercel are outside this migration scope.
