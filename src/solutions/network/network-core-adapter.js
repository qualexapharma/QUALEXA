/**
 * Adaptateur QUALEXA NETWORK vers les services transversaux CORE.
 *
 * Toutes les identités sont lues depuis le contexte fourni par CORE.
 * Cet adaptateur ne reçoit jamais d'identifiant utilisateur depuis l'interface.
 * Les méthodes absentes d'un service CORE restent indisponibles (échec fermé).
 */

const asArray = value => Array.isArray(value) ? value : [];

/** Crée une façade NETWORK sur les services CORE déjà disponibles. */
export function createNetworkCoreAdapter({
  getContext = () => null,
  notifications = null,
  connect = null
} = {}) {
  function getExecutionContext() {
    const context = getContext();
    const user = context?.user;
    if (!user?.id) {
      throw new Error("CORE_IDENTITY_CONTEXT_REQUIRED");
    }
    return Object.freeze({
      user: Object.freeze({ ...user }),
      organization: context.company ?? context.organization ?? null
    });
  }

  /** Retourne uniquement les notifications du compte authentifié par CORE. */
  function getNotifications() {
    const { user } = getExecutionContext();
    if (typeof notifications?.listNotifications !== "function") return [];
    return asArray(notifications.listNotifications(user.id))
      .filter(item => item && item.userId === user.id)
      .map(item => ({ ...item }));
  }

  /** Marque une notification appartenant à l'utilisateur courant comme lue. */
  function markNotificationAsRead(notificationId) {
    const id = String(notificationId ?? "").trim();
    if (!id) throw new Error("NOTIFICATION_ID_REQUIRED");
    const { user } = getExecutionContext();
    if (typeof notifications?.markNotificationRead !== "function") {
      throw new Error("CORE_NOTIFICATION_READ_SERVICE_UNAVAILABLE");
    }
    return notifications.markNotificationRead(id, user.id);
  }

  /** Marque comme lues les seules notifications non lues du compte courant. */
  function markAllNotificationsAsRead() {
    const unread = getNotifications().filter(item => !item.readAt);
    for (const item of unread) markNotificationAsRead(item.id);
    return unread.length;
  }

  /** Ouvre CONNECT uniquement si son point d'entrée transversal est exposé. */
  function openConnect() {
    if (typeof connect?.open !== "function") return false;
    return connect.open() !== false;
  }

  return Object.freeze({
    getExecutionContext,
    getNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    openConnect
  });
}
