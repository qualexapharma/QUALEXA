/** Bus d'événements en mémoire, isolé par instance et sans dépendance DOM. */
export function createEventBus() {
  const listeners = new Map();
  return Object.freeze({
    subscribe(type, handler) {
      if (typeof type !== "string" || !type.trim() || typeof handler !== "function") throw new TypeError("Type et handler requis.");
      const bucket = listeners.get(type) || new Set(); bucket.add(handler); listeners.set(type, bucket);
      return () => { bucket.delete(handler); if (!bucket.size) listeners.delete(type); };
    },
    publish(type, payload) {
      const bucket = listeners.get(type); if (!bucket) return 0;
      for (const handler of [...bucket]) handler(payload);
      return bucket.size;
    },
    clear() { listeners.clear(); }
  });
}
