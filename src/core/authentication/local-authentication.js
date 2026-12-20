/**
 * Service d'authentification locale extrait du flux historique.
 * La comparaison du mot de passe reste compatible avec le format historique ;
 * ce module ne prétend pas fournir un stockage sécurisé des mots de passe.
 */
export function authenticateLocalUser({
  users,
  username,
  password,
  now = new Date(),
  maxFailedAttempts = 5,
  lockoutDurationMs = 15 * 60 * 1000
}) {
  if (!Array.isArray(users)) throw new TypeError("La liste des utilisateurs est obligatoire.");
  const normalizedUsername = String(username ?? "").trim().toLowerCase();
  const user = users.find(item => String(item.username ?? "").toLowerCase() === normalizedUsername);
  if (!user) {
    return {
      ok: false,
      reason: "unknown_user",
      status: 401,
      message: "Identifiant ou mot de passe incorrect.",
      username: normalizedUsername
    };
  }

  if (user.active === false) {
    return {
      ok: false,
      reason: "inactive_user",
      status: 403,
      message: "Compte désactivé. Contacte l’administrateur.",
      user
    };
  }

  const currentTime = now instanceof Date ? now : new Date(now);
  if (user.login_locked_until && new Date(user.login_locked_until) > currentTime) {
    return {
      ok: false,
      reason: "locked_user",
      status: 423,
      message: "Compte temporairement bloqué après cinq échecs. Réessaie après expiration ou contacte l’administrateur.",
      user
    };
  }

  if (user.login_locked_until && new Date(user.login_locked_until) <= currentTime) {
    user.login_locked_until = null;
    user.login_failed_attempts = 0;
  }

  if (String(user.password || "") !== String(password ?? "")) {
    const previousAttempts = Number(user.login_failed_attempts) || 0;
    user.login_failed_attempts = previousAttempts + 1;
    if (user.login_failed_attempts >= maxFailedAttempts) {
      user.login_locked_until = new Date(currentTime.getTime() + lockoutDurationMs).toISOString();
    }
    return {
      ok: false,
      reason: "invalid_password",
      status: 401,
      message: user.login_locked_until
        ? "Compte temporairement bloqué après cinq échecs. Contacte un administrateur ou modérateur."
        : "Identifiant ou mot de passe incorrect.",
      user,
      previousAttempts,
      failedAttempts: user.login_failed_attempts,
      lockedUntil: user.login_locked_until || null
    };
  }

  user.login_failed_attempts = 0;
  user.login_locked_until = null;
  return { ok: true, user };
}
