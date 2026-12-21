/**
 * QUALEXA CORE — PostgreSQL repository profils / messagerie.
 * V1.0.0 — adaptateur serveur uniquement (ne jamais importer dans le navigateur).
 *
 * Dépendances injectées : Pool compatible node-postgres, résolution d'identité CORE,
 * stockage privé des avatars et writer du service central de notifications.
 * Aucune identité reçue du navigateur n'est considérée comme authentifiée.
 */
const REQUIRED = ["query", "connect"];

function assertDependencies({ pool, getAuthenticatedActor, resolveUserByEmail, notificationWriter, avatarStorage }) {
  if (!pool || !REQUIRED.every(key => typeof pool[key] === "function")) throw new TypeError("CORE_PEOPLE_PG_POOL_REQUIRED");
  if (typeof getAuthenticatedActor !== "function") throw new TypeError("CORE_AUTH_SESSION_RESOLVER_REQUIRED");
  if (typeof resolveUserByEmail !== "function") throw new TypeError("CORE_USER_RESOLVER_REQUIRED");
  if (typeof notificationWriter?.createMessageReceived !== "function" ||
      typeof notificationWriter?.listForUser !== "function" ||
      typeof notificationWriter?.markReadForUser !== "function") {
    throw new TypeError("CORE_NOTIFICATION_WRITER_REQUIRED");
  }
  if (typeof avatarStorage?.putPrivateImage !== "function" ||
      typeof avatarStorage?.createReadUrl !== "function" ||
      typeof avatarStorage?.deletePrivate !== "function") {
    throw new TypeError("CORE_PRIVATE_AVATAR_STORAGE_REQUIRED");
  }
}

const sameId = (a, b) => String(a ?? "") === String(b ?? "");
const profileCompanyKey = companyId => companyId ?? "";

async function transaction(pool, callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* preserve original failure */ }
    throw error;
  } finally {
    client.release();
  }
}

export function createPostgresPeopleRepository(dependencies = {}) {
  assertDependencies(dependencies);
  const { pool, getAuthenticatedActor, resolveUserByEmail, notificationWriter, avatarStorage } = dependencies;

  async function authorize(userId, companyId) {
    const actor = await getAuthenticatedActor();
    if (!actor?.userId || !sameId(actor.userId, userId)) throw new Error("CORE_SERVER_ACTOR_MISMATCH");
    if (!sameId(actor.companyId ?? null, companyId ?? null)) throw new Error("CORE_SERVER_COMPANY_MISMATCH");
    return actor;
  }

  return Object.freeze({
    async getProfile({ userId, companyId }) {
      await authorize(userId, companyId);
      const { rows } = await pool.query(
        "SELECT user_id, company_id, first_name, last_name, phone, linkedin_url, headline, bio, visibility, avatar_key, updated_at FROM core_people_profiles WHERE user_id = $1 AND company_id = $2",
        [userId, profileCompanyKey(companyId)]
      );
      const row = rows[0] || null;
      if (!row) return null;
      const avatarUrl = row.avatar_key ? await avatarStorage.createReadUrl(row.avatar_key, { userId, companyId, expiresInSeconds: 300 }) : null;
      return { ...row, avatar_url: avatarUrl };
    },

    async updateProfile({ userId, companyId, profile }) {
      await authorize(userId, companyId);
      const { rows } = await pool.query(
        `INSERT INTO core_people_profiles
          (user_id, company_id, first_name, last_name, phone, linkedin_url, headline, bio, visibility, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW())
         ON CONFLICT (user_id, company_id) DO UPDATE SET
          first_name=EXCLUDED.first_name, last_name=EXCLUDED.last_name, phone=EXCLUDED.phone,
          linkedin_url=EXCLUDED.linkedin_url, headline=EXCLUDED.headline, bio=EXCLUDED.bio,
          visibility=EXCLUDED.visibility, updated_at=NOW()
         RETURNING user_id, company_id, first_name, last_name, phone, linkedin_url, headline, bio, visibility, avatar_key, updated_at`,
        [userId, profileCompanyKey(companyId), profile.firstName, profile.lastName, profile.phone, profile.linkedinUrl, profile.headline, profile.bio, profile.visibility]
      );
      return rows[0];
    },

    async uploadAvatar({ userId, companyId, file }) {
      await authorize(userId, companyId);
      // Le service de stockage doit inspecter le contenu réel, réencoder et refuser
      // les fichiers dont le contenu ne correspond pas à une image autorisée.
      const stored = await avatarStorage.putPrivateImage(file, { userId, companyId, maxBytes: 2 * 1024 * 1024 });
      if (!stored?.key) throw new Error("CORE_AVATAR_STORAGE_FAILED");
      try {
        const updated = await pool.query(
          `UPDATE core_people_profiles SET avatar_key = $3, updated_at = NOW()
           WHERE user_id = $1 AND company_id = $2 RETURNING user_id`,
          [userId, profileCompanyKey(companyId), stored.key]
        );
        if (!updated.rows[0]) throw new Error("CORE_PROFILE_MUST_EXIST_BEFORE_AVATAR");
      } catch (error) {
        await avatarStorage.deletePrivate(stored.key).catch(() => {});
        throw error;
      }
      return { key: stored.key, url: await avatarStorage.createReadUrl(stored.key, { userId, companyId, expiresInSeconds: 300 }) };
    },

    async listMessages({ userId, companyId, folder, pagination }) {
      await authorize(userId, companyId);
      if (folder !== "inbox" && folder !== "sent") throw new Error("CORE_MESSAGE_FOLDER_INVALID");
      const ownerColumn = folder === "inbox" ? "recipient_id" : "sender_id";
      const companyColumn = folder === "inbox" ? "recipient_company_id" : "sender_company_id";
      const offset = (pagination.page - 1) * pagination.pageSize;
      const { rows } = await pool.query(
        `SELECT id, sender_id, recipient_id, sender_company_id, recipient_company_id, subject, body, created_at, read_at
         FROM core_private_messages WHERE ${ownerColumn} = $1 AND ${companyColumn} IS NOT DISTINCT FROM $2
         ORDER BY created_at DESC LIMIT $3 OFFSET $4`,
        [userId, companyId, pagination.pageSize, offset]
      );
      return { items: rows, page: pagination.page, pageSize: pagination.pageSize };
    },

    async sendMessage({ senderId, senderCompanyId, recipientEmail, subject, body }) {
      await authorize(senderId, senderCompanyId);
      return transaction(pool, async client => {
        const recipient = await resolveUserByEmail(recipientEmail, { client });
        if (!recipient?.userId || sameId(recipient.userId, senderId)) throw new Error("CORE_MESSAGE_RECIPIENT_NOT_AVAILABLE");
        const inserted = await client.query(
          `INSERT INTO core_private_messages
            (sender_id, recipient_id, sender_company_id, recipient_company_id, subject, body, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,NOW())
           RETURNING id, sender_id, recipient_id, sender_company_id, recipient_company_id, subject, body, created_at, read_at`,
          [senderId, recipient.userId, senderCompanyId, recipient.companyId ?? null, subject, body]
        );
        const message = inserted.rows[0];
        await notificationWriter.createMessageReceived(client, {
          recipientUserId: recipient.userId,
          recipientCompanyId: recipient.companyId ?? null,
          senderUserId: senderId,
          messageId: message.id,
          subject
        });
        return message;
      });
    },

    async markMessageRead({ userId, companyId, messageId }) {
      await authorize(userId, companyId);
      const { rows } = await pool.query(
        `UPDATE core_private_messages SET read_at = COALESCE(read_at, NOW())
         WHERE id = $1 AND recipient_id = $2 AND recipient_company_id IS NOT DISTINCT FROM $3
         RETURNING id, read_at`,
        [messageId, userId, companyId]
      );
      if (!rows[0]) throw new Error("CORE_MESSAGE_NOT_FOUND_OR_FORBIDDEN");
      return rows[0];
    },

    async listNotifications({ userId, companyId, pagination }) {
      await authorize(userId, companyId);
      return notificationWriter.listForUser({ userId, companyId, pagination });
    },

    async markNotificationRead({ userId, companyId, notificationId }) {
      await authorize(userId, companyId);
      return notificationWriter.markReadForUser({ userId, companyId, notificationId });
    }
  });
}
