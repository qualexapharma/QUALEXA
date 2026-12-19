/**
 * Frontière de services métier E-Logbook.
 * Cette façade impose des dépendances explicites pour l'extraction progressive
 * des équipements, opérations, registres complémentaires et exports.
 * Elle ne remplace pas encore les gestionnaires historiques de l'interface.
 */
const REQUIRED = ["equipment", "operations", "businessRegisters", "exports"];

export function createElogbookServiceBoundary(services) {
  for (const name of REQUIRED) {
    if (!services || typeof services[name] !== "object" || services[name] === null) {
      throw new TypeError(`Service E-Logbook manquant : ${name}`);
    }
  }
  return Object.freeze({
    equipment: Object.freeze({ ...services.equipment }),
    operations: Object.freeze({ ...services.operations }),
    businessRegisters: Object.freeze({ ...services.businessRegisters }),
    exports: Object.freeze({ ...services.exports })
  });
}
