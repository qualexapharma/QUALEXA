import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import pg from 'pg';
import argon2 from 'argon2';
import nodemailer from 'nodemailer';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

const { Pool } = pg;
const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const cookieName = 'elogbook_session';
const sessionDays = 8;

const DEFAULT_STRUCTURES = [
  'Production',
  'Maintenance',
  'Contrôle qualité',
  'Métrologie',
  'Utilité',
  'Gestion de stock'
];

const PASSWORD_MIN_LENGTH = 12;

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
if (!process.env.APP_ORIGIN) throw new Error('APP_ORIGIN is required');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
  ssl: process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: true }
});

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});

const bootstrapLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-7',
  legacyHeaders: false
});

function hashToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}

function setSessionCookie(res, token) {
  res.cookie(cookieName, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/',
    maxAge: sessionDays * 24 * 60 * 60 * 1000
  });
}

function clearSessionCookie(res) {
  res.clearCookie(cookieName, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/'
  });
}

function requireSameOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin) return res.status(403).json({ error: 'En-tête Origin obligatoire pour cette requête.' });

  let parsedOrigin;

  try {
    parsedOrigin = new URL(origin);
  } catch {
    return res.status(403).json({ error: 'Origine non autorisée.' });
  }

  const forwardedHost = req.get('x-forwarded-host')?.split(',')[0].trim();
  const requestHost = (forwardedHost || req.get('host') || '').toLowerCase();

  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0].trim();
  const requestProto = (forwardedProto || req.protocol || '').toLowerCase();

  const sameRequestOrigin =
    parsedOrigin.host.toLowerCase() === requestHost &&
    parsedOrigin.protocol === `${requestProto}:`;

  const configuredOrigin = origin === process.env.APP_ORIGIN;

  if (!configuredOrigin && !sameRequestOrigin) {
    return res.status(403).json({ error: 'Origine non autorisée.' });
  }

  next();
}

app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return requireSameOrigin(req, res, next);
  }
  next();
});

async function withTransaction(work) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function isQaUser(auth) {
  return auth.level === 'qa' || auth.role === 'quality_assurance';
}

function isVerifierUser(auth) {
  return auth.level === 'verifier';
}

function isAdminUser(auth) {
  return auth.role === 'admin' || auth.level === 'admin';
}

function isGlobalAdmin(auth) {
  return auth.role === 'admin' &&
    auth.level === 'admin' &&
    !auth.company_id;
}

function isStructureModerator(auth) {
  return auth.level === 'moderator' &&
    !!auth.company_id &&
    !!auth.structure_id;
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validatePassword(password) {
  return typeof password === 'string' &&
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= 1024;
}

function httpError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function isUniqueViolation(error) {
  return error?.code === '23505';
}

// The owner connection is used only server-side to resolve a session.
// Normal application queries switch to elogbook_app and use RLS.
async function authenticate(req, res, next) {
  const token = req.cookies?.[cookieName];

  if (!token || token.length < 40 || token.length > 200) {
    return res.status(401).json({ error: 'Session requise.' });
  }

  try {
    const tokenHash = hashToken(token);

    const identity = await withTransaction(async client => {
      const found = await client.query(
        `SELECT
            s.id AS session_id,
            s.user_id,
            u.username,
            u.full_name,
            u.role,
            u.level,
            u.company_id,
            u.structure_id,
            u.department,
            u.active
         FROM public.user_sessions s
         JOIN public.users u ON u.id = s.user_id
         WHERE s.token_hash = $1
           AND s.revoked_at IS NULL
           AND s.expires_at > now()
           AND u.active = true
         LIMIT 1`,
        [tokenHash]
      );

      if (!found.rowCount) return null;

      const user = found.rows[0];

      await client.query('SET LOCAL ROLE elogbook_app');

      await client.query(
        `SELECT
          set_config('app.user_id', $1, true),
          set_config('app.company_id', $2, true),
          set_config('app.department', $3, true),
          set_config('app.level', $4, true),
          set_config('app.role', $5, true)`,
        [
          user.user_id,
          user.company_id ?? '',
          user.department ?? '',
          user.level ?? '',
          user.role ?? ''
        ]
      );

      await client.query(
        'UPDATE public.user_sessions SET last_seen_at = now() WHERE id = $1',
        [user.session_id]
      );

      return user;
    });

    if (!identity) {
      return res.status(401).json({ error: 'Session expirée ou invalide.' });
    }

    req.auth = identity;
    next();
  } catch (error) {
    next(error);
  }
}

app.get('/api/health', async (_req, res) => {
  try {
    const result = await pool.query('SELECT 1 AS db_ok');

    res.json({
      status: 'ok',
      database: result.rows[0].db_ok === 1,
      api: 'E-Logbook GMP V7.8'
    });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

// ---------------------------------------------------------
// BOOTSTRAP
// Création de la première entreprise et de l'administrateur.
// L'administrateur reste global : company_id = NULL.
// ---------------------------------------------------------


const consultingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Trop de demandes depuis cette connexion. Réessaie plus tard.' }
});

// ---------------------------------------------------------
// PUBLIC CONSULTING CONTACT FORM
// ---------------------------------------------------------
app.post('/api/consulting-request', consultingLimiter, async (req, res) => {
  try {
    const body = req.body ?? {};
    // Honeypot: silently accept automated submissions without sending mail.
    if (typeof body.website === 'string' && body.website.trim()) {
      return res.json({ sent: true, message: 'Votre demande a bien été prise en compte.' });
    }
    const fields = {
      lastName: normalizeText(body.lastName),
      firstName: normalizeText(body.firstName),
      email: normalizeText(body.email),
      phone: normalizeText(body.phone),
      company: normalizeText(body.company),
      linkedin: normalizeText(body.linkedin),
      caseDescription: normalizeText(body.caseDescription)
    };
    if (!fields.lastName || !fields.firstName || !fields.phone || !fields.caseDescription ||
        typeof body.consent !== 'boolean' || !body.consent) {
      return res.status(400).json({ error: 'Merci de renseigner tous les champs obligatoires et de confirmer votre accord.' });
    }
    if (fields.lastName.length > 80 || fields.firstName.length > 80 ||
        fields.email.length > 254 || fields.phone.length > 40 ||
        fields.company.length > 120 || fields.linkedin.length > 300 ||
        fields.caseDescription.length > 5000) {
      return res.status(400).json({ error: 'Un ou plusieurs champs dépassent la longueur autorisée.' });
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(fields.email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    if (fields.linkedin && !/^https:\/\/(www\.)?linkedin\.com\//i.test(fields.linkedin)) {
      return res.status(400).json({ error: 'Le lien LinkedIn doit être une adresse LinkedIn HTTPS valide.' });
    }
    const smtpUser = process.env.SMTP_USER;
    const smtpPassword = process.env.SMTP_APP_PASSWORD;
    if (!smtpUser || !smtpPassword) {
      console.error('Consulting email is not configured: SMTP_USER / SMTP_APP_PASSWORD missing.');
      return res.status(503).json({ error: 'Le formulaire est momentanément indisponible. Merci de réessayer ultérieurement.' });
    }
    const safe = value => value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const emailHtml = `<div style="font-family:Arial,sans-serif;color:#18313b;max-width:680px">
      <div style="padding:22px;background:#102f3b;color:#fff"><h2 style="margin:0">Nouvelle demande de consulting QUALEXA</h2></div>
      <div style="padding:24px;background:#f5f9fa">
      <p><b>Nom :</b> ${safe(fields.lastName)}</p>
      <p><b>Prénom :</b> ${safe(fields.firstName)}</p>
      <p><b>E-mail :</b> ${safe(fields.email)}</p>
      <p><b>WhatsApp / Téléphone :</b> ${safe(fields.phone)}</p>
      <p><b>Entreprise :</b> ${safe(fields.company || 'Non renseignée')}</p>
      <p><b>LinkedIn :</b> ${safe(fields.linkedin || 'Non renseigné')}</p>
      <hr><p><b>Description du besoin :</b></p><p>${safe(fields.caseDescription).replace(/\n/g, '<br>')}</p>
      <hr><small>Consentement de contact confirmé par le demandeur.</small></div></div>`;
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: smtpUser, pass: smtpPassword },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });
    await transporter.sendMail({
      from: `QUALEXA Consulting <${smtpUser}>`,
      to: 'qualexapharma@gmail.com',
      replyTo: fields.email,
      subject: `Demande de consulting QUALEXA — ${fields.firstName} ${fields.lastName}`,
      text: [
        'Nouvelle demande de consulting QUALEXA',
        `Nom : ${fields.lastName}`,
        `Prénom : ${fields.firstName}`,
        `E-mail : ${fields.email}`,
        `WhatsApp / Téléphone : ${fields.phone}`,
        `Entreprise : ${fields.company || 'Non renseignée'}`,
        `LinkedIn : ${fields.linkedin || 'Non renseigné'}`,
        '',
        'Description du besoin :',
        fields.caseDescription
      ].join('\n'),
      html: emailHtml
    });
    res.json({ sent: true, message: 'Votre demande a bien été envoyée à QUALEXA. Nous vous recontacterons.' });
  } catch (error) {
    console.error('Consulting request error:', error?.message ?? 'unknown');
    res.status(500).json({ error: 'Une erreur est survenue lors de l’envoi. Réessaie plus tard.' });
  }
});

app.post('/api/bootstrap', bootstrapLimiter, async (req, res, next) => {
  try {
    const supplied = req.get('x-bootstrap-secret');

    if (
      !process.env.BOOTSTRAP_SECRET ||
      !safeEqual(supplied, process.env.BOOTSTRAP_SECRET)
    ) {
      return res.status(403).json({
        error: 'Autorisation de configuration refusée.'
      });
    }

    const {
      companyName,
      adminUsername,
      adminFullName,
      adminPassword
    } = req.body ?? {};

    if (
      ![companyName, adminUsername, adminFullName, adminPassword]
        .every(value => typeof value === 'string' && value.trim())
    ) {
      return res.status(400).json({
        error: 'Tous les champs sont obligatoires.'
      });
    }

    if (adminPassword.length < 14) {
      return res.status(400).json({
        error: 'Le mot de passe initial doit contenir au moins 14 caractères.'
      });
    }

    const normalizedCompanyName = normalizeText(companyName);
    const normalizedUsername = normalizeText(adminUsername).toLowerCase();

    const passwordHash = await argon2.hash(adminPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1
    });

    const created = await withTransaction(async client => {
      const count = await client.query(
        `SELECT
          (SELECT count(*) FROM public.users) AS users,
          (SELECT count(*) FROM public.companies) AS companies`
      );

      if (
        Number(count.rows[0].users) !== 0 ||
        Number(count.rows[0].companies) !== 0
      ) {
        throw httpError('Le système a déjà été initialisé.', 409);
      }

      const companyId = randomUUID();
      const adminId = randomUUID();

      await client.query(
        'INSERT INTO public.companies(id, name, active) VALUES($1, $2, true)',
        [companyId, normalizedCompanyName]
      );

      const structures = [];

      for (const name of DEFAULT_STRUCTURES) {
        const structureId = randomUUID();

        await client.query(
          `INSERT INTO public.structures(id, company_id, name, active)
           VALUES($1, $2, $3, true)`,
          [structureId, companyId, name]
        );

        structures.push({
          id: structureId,
          name
        });
      }

      await client.query(
        `INSERT INTO public.users(
          id, username, password_hash, full_name, role, level,
          company_id, structure_id, department, active
        )
        VALUES(
          $1, $2, $3, $4, 'admin', 'admin',
          NULL, NULL, 'Toutes les structures', true
        )`,
        [
          adminId,
          normalizedUsername,
          passwordHash,
          normalizeText(adminFullName)
        ]
      );

      return {
        companyId,
        adminId,
        structures
      };
    });

    res.status(201).json({
      status: 'initialized',
      companyId: created.companyId,
      adminId: created.adminId,
      structures: created.structures,
      message: 'Compte administrateur initial créé. Supprimez maintenant BOOTSTRAP_SECRET de la configuration.'
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({
        error: 'Une entreprise ou un identifiant portant ce nom existe déjà.'
      });
    }
    next(error);
  }
});

// ---------------------------------------------------------
// LOGIN
// ---------------------------------------------------------

app.post('/api/login', loginLimiter, async (req, res, next) => {
  try {
    const username = normalizeText(req.body?.username).toLowerCase();
    const password = String(req.body?.password ?? '');

    if (
      !username ||
      !password ||
      username.length > 120 ||
      password.length > 1024
    ) {
      return res.status(400).json({
        error: 'Identifiant ou mot de passe incorrect.'
      });
    }

    const result = await pool.query(
      `SELECT id, username, password_hash, active
       FROM public.users
       WHERE lower(username) = lower($1)
       LIMIT 1`,
      [username]
    );

    const user = result.rows[0];

    if (
      !user ||
      user.active !== true ||
      !user.password_hash ||
      !(await argon2.verify(user.password_hash, password))
    ) {
      return res.status(401).json({
        error: 'Identifiant ou mot de passe incorrect.'
      });
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    const expiresAt = new Date(
      Date.now() + sessionDays * 24 * 60 * 60 * 1000
    );

    await pool.query(
      `INSERT INTO public.user_sessions(
        id, user_id, token_hash, expires_at, user_agent
      )
      VALUES($1, $2, $3, $4, $5)`,
      [
        randomUUID(),
        user.id,
        tokenHash,
        expiresAt,
        String(req.get('user-agent') ?? '').slice(0, 500) || null
      ]
    );

    setSessionCookie(res, token);
    res.json({ authenticated: true });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// CURRENT USER
// ---------------------------------------------------------

app.get('/api/me', authenticate, (req, res) => {
  const user = req.auth;

  res.json({
    id: user.user_id,
    username: user.username,
    full_name: user.full_name,
    role: user.role,
    level: user.level,
    company_id: user.company_id,
    structure_id: user.structure_id,
    department: user.department
  });
});

// ---------------------------------------------------------
// RESTRICTED DATABASE TRANSACTION
// ---------------------------------------------------------

async function withUserTransaction(auth, work) {
  return withTransaction(async client => {
    await client.query('SET LOCAL ROLE elogbook_app');

    await client.query(
      `SELECT
        set_config('app.user_id', $1, true),
        set_config('app.company_id', $2, true),
        set_config('app.department', $3, true),
        set_config('app.level', $4, true),
        set_config('app.role', $5, true)`,
      [
        auth.user_id,
        auth.company_id ?? '',
        auth.department ?? '',
        auth.level ?? '',
        auth.role ?? ''
      ]
    );

    return work(client);
  });
}

// ---------------------------------------------------------
// PUBLIC DATA TRANSFORMERS
// ---------------------------------------------------------

function publicEquipment(row) {
  return {
    ...(row.equipment_data ?? {}),
    id: row.id,
    company_id: row.company_id,
    structure_id: row.structure_id,
    department: row.department,
    code: row.code,
    name: row.name,
    equipment_type: row.equipment_type,
    location: row.location,
    manufacturer: row.manufacturer,
    serial: row.serial,
    status: row.status,
    clean_last_major_at: row.clean_last_major_at,
    clean_valid_until: row.clean_valid_until,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function publicOperation(row) {
  return {
    ...(row.operation_data ?? {}),
    id: row.id,
    company_id: row.company_id,
    structure_id: row.structure_id,
    department: row.department,
    equipment_id: row.equipment_id,
    register_id: row.register_id ?? null,
    record_mode: row.record_mode ?? 'B',
    operation_code: row.operation_code,
    declaration_at: row.declaration_at,
    system_entered_at: row.system_entered_at,
    operation_start_at: row.operation_start_at,
    operation_end_at: row.operation_end_at,
    operation_duration_minutes: row.operation_duration_minutes,
    type: row.type,
    cleaning_subtype: row.cleaning_subtype,
    description: row.description,
    product: row.product,
    batch: row.batch,
    previous_product: row.previous_product,
    previous_batch: row.previous_batch,
    previous_operation_id: row.previous_operation_id,
    previous_product_override: row.previous_product_override,
    previous_product_override_reason: row.previous_product_override_reason,
    realizer_name: row.realizer_name,
    created_by_id: row.created_by_id,
    created_by_name: row.created_by_name,
    declared_by_id: row.declared_by_id,
    declared_by_name: row.declared_by_name,
    measured_value: row.measured_value,
    observation: row.observation,
    final_status: row.final_status,
    late_entry: row.late_entry,
    late_justification: row.late_justification,
    status: row.status,
    workflow_stage: row.workflow_stage,
    verification_exempt: row.verification_exempt,
    cancelled_at: row.cancelled_at,
    cancelled_by_id: row.cancelled_by_id,
    cancelled_by: row.cancelled_by,
    cancellation_reason: row.cancellation_reason,
    cancellation_detail: row.cancellation_detail,
    rejected_stage: row.rejected_stage,
    rejected_at: row.rejected_at,
    rejected_by: row.rejected_by,
    rejected_by_id: row.rejected_by_id,
    rejection_reason: row.rejection_reason,
    corrected_at: row.corrected_at,
    corrected_by: row.corrected_by,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

// ---------------------------------------------------------
// AUDIT TRAIL
// companyId peut être précisé pour les opérations globales.
// ---------------------------------------------------------

function writeAudit(client, auth, {
  action,
  table,
  id,
  summary,
  oldValue = null,
  newValue = null,
  reason = null,
  department = null,
  companyId = auth.company_id,
  operationCode = null
}) {
  return client.query(
    `INSERT INTO public.audit_events(
      id, occurred_at, timestamp, actor_id, actor_name,
      action, action_type, table_name, record_id,
      company_id, department, operation_id, summary,
      old_value, new_value, reason, event_data
    )
    VALUES(
      $1, now(), now(), $2, $3,
      $4, $4, $5, $6,
      $7, $8, $9, $10,
      $11::jsonb, $12::jsonb, $13, $14::jsonb
    )`,
    [
      randomUUID(),
      auth.user_id,
      auth.full_name,
      action,
      table,
      id,
      companyId,
      department ?? auth.department,
      table === 'operations' ? id : null,
      summary,
      oldValue ? JSON.stringify(oldValue) : null,
      newValue ? JSON.stringify(newValue) : null,
      reason,
      JSON.stringify({
        source: 'api',
        actor_role: auth.role,
        operation_code: operationCode
      })
    ]
  );
}

// ---------------------------------------------------------
// COMPANIES AND STRUCTURES
// Global administrator only.
// ---------------------------------------------------------

app.post('/api/companies', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;

    if (!isGlobalAdmin(auth)) {
      return res.status(403).json({
        error: 'Seul l’administrateur global peut créer une entreprise.'
      });
    }

    const name = normalizeText(req.body?.name);

    if (!name || name.length > 150) {
      return res.status(400).json({
        error: 'Le nom de l’entreprise est obligatoire et limité à 150 caractères.'
      });
    }

    const result = await withUserTransaction(auth, async client => {
      const companyId = randomUUID();

      const companyResult = await client.query(
        `INSERT INTO public.companies(id, name, active)
         VALUES($1, $2, true)
         RETURNING id, name, active, created_at`,
        [companyId, name]
      );

      const structures = [];

      for (const structureName of DEFAULT_STRUCTURES) {
        const structureId = randomUUID();

        const structureResult = await client.query(
          `INSERT INTO public.structures(id, company_id, name, active)
           VALUES($1, $2, $3, true)
           RETURNING id, company_id, name, active`,
          [structureId, companyId, structureName]
        );

        structures.push(structureResult.rows[0]);
      }

      await writeAudit(client, auth, {
        action: 'COMPANY_CREATED',
        table: 'companies',
        id: companyId,
        companyId,
        summary: `Création de l’entreprise ${name}`,
        newValue: {
          name,
          structures: DEFAULT_STRUCTURES
        }
      });

      return {
        company: companyResult.rows[0],
        structures
      };
    });

    res.status(201).json(result);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({
        error: 'Une entreprise portant ce nom existe déjà.'
      });
    }
    next(error);
  }
});

app.patch('/api/companies/:id', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;

    if (!isGlobalAdmin(auth)) {
      return res.status(403).json({
        error: 'Seul l’administrateur global peut modifier une entreprise.'
      });
    }

    const result = await withUserTransaction(auth, async client => {
      const beforeResult = await client.query(
        'SELECT id, name, active FROM public.companies WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );

      if (!beforeResult.rowCount) {
        throw httpError('Entreprise introuvable.', 404);
      }

      const before = beforeResult.rows[0];

      const name = req.body?.name === undefined
        ? before.name
        : normalizeText(req.body.name);

      const active = req.body?.active === undefined
        ? before.active
        : req.body.active;

      if (!name || name.length > 150) {
        throw httpError('Nom d’entreprise invalide.');
      }

      if (typeof active !== 'boolean') {
        throw httpError('Le statut de l’entreprise doit être actif ou inactif.');
      }

      const updated = await client.query(
        `UPDATE public.companies
         SET name = $2, active = $3
         WHERE id = $1
         RETURNING id, name, active`,
        [req.params.id, name, active]
      );

      await writeAudit(client, auth, {
        action: 'COMPANY_UPDATED',
        table: 'companies',
        id: req.params.id,
        companyId: req.params.id,
        summary: `Modification de l’entreprise ${name}`,
        oldValue: before,
        newValue: updated.rows[0]
      });

      return updated.rows[0];
    });

    res.json(result);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({
        error: 'Une entreprise portant ce nom existe déjà.'
      });
    }
    next(error);
  }
});

// ---------------------------------------------------------
// USER MANAGEMENT
// Global administrator: all companies.
// Moderator: own company and own structure only.
// ---------------------------------------------------------

app.post('/api/users', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;
    const d = req.body ?? {};

    const username = normalizeText(d.username).toLowerCase();
    const fullName = normalizeText(d.full_name);
    const password = String(d.password ?? '');

    if (!username || username.length > 120) {
      return res.status(400).json({
        error: 'Identifiant obligatoire (120 caractères maximum).'
      });
    }

    if (!/^[a-z0-9._-]+$/.test(username)) {
      return res.status(400).json({
        error: 'L’identifiant ne peut contenir que des lettres minuscules, chiffres, points, tirets et tirets bas.'
      });
    }

    if (!fullName || fullName.length > 200) {
      return res.status(400).json({
        error: 'Le nom complet est obligatoire.'
      });
    }

    if (!validatePassword(password)) {
      return res.status(400).json({
        error: `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`
      });
    }

    const globalAdmin = isGlobalAdmin(auth);
    const moderator = isStructureModerator(auth);

    if (!globalAdmin && !moderator) {
      return res.status(403).json({
        error: 'Droit de création de compte insuffisant.'
      });
    }

    const role = normalizeText(d.role || 'user');
    const level = normalizeText(d.level || 'operator');

    // Un administrateur global ne peut pas être créé depuis cette route.
    // Le compte global initial est créé exclusivement par bootstrap.
    if (role === 'admin' || level === 'admin') {
      return res.status(403).json({
        error: 'La création d’un administrateur global n’est pas autorisée depuis cette interface.'
      });
    }

    const allowedLevels = ['operator', 'verifier', 'moderator', 'qa'];

    if (!allowedLevels.includes(level)) {
      return res.status(400).json({
        error: 'Niveau d’habilitation invalide.'
      });
    }

    if (!['user', 'quality_assurance'].includes(role)) {
      return res.status(400).json({
        error: 'Rôle utilisateur invalide.'
      });
    }

    if ((level === 'qa') !== (role === 'quality_assurance')) {
      return res.status(400).json({
        error: 'Le rôle Assurance qualité doit être associé au niveau AQ, et inversement.'
      });
    }

    if (moderator && (level !== 'operator' || role !== 'user')) {
      return res.status(403).json({
        error: 'Le modérateur peut uniquement créer des comptes opérateurs dans sa structure.'
      });
    }

    const companyId = globalAdmin
      ? normalizeText(d.company_id)
      : auth.company_id;

    const structureId = globalAdmin
      ? normalizeText(d.structure_id)
      : auth.structure_id;

    if (!companyId || !structureId) {
      return res.status(400).json({
        error: 'Entreprise et structure obligatoires.'
      });
    }

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1
    });

    const result = await withUserTransaction(auth, async client => {
      const structureResult = await client.query(
        `SELECT id, company_id, name
         FROM public.structures
         WHERE id = $1
           AND company_id = $2
           AND active = true`,
        [structureId, companyId]
      );

      if (!structureResult.rowCount) {
        throw httpError('Structure introuvable ou inactive dans cette entreprise.', 400);
      }

      const structure = structureResult.rows[0];

      if (moderator && structure.id !== auth.structure_id) {
        throw httpError('Vous ne pouvez créer un compte que dans votre structure.', 403);
      }

      const userId = randomUUID();

      const inserted = await client.query(
        `INSERT INTO public.users(
          id, username, password_hash, full_name,
          role, level, company_id, structure_id,
          department, active, signature_label
        )
        VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9, true, $10)
        RETURNING
          id, username, full_name, role, level,
          company_id, structure_id, department,
          active, signature_label`,
        [
          userId,
          username,
          passwordHash,
          fullName,
          role,
          level,
          companyId,
          structureId,
          structure.name,
          normalizeText(d.signature_label) || null
        ]
      );

      await writeAudit(client, auth, {
        action: 'USER_CREATED',
        table: 'users',
        id: userId,
        companyId,
        department: structure.name,
        summary: `Création du compte ${username}`,
        newValue: inserted.rows[0]
      });

      return inserted.rows[0];
    });

    res.status(201).json(result);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({
        error: 'Cet identifiant est déjà utilisé.'
      });
    }
    next(error);
  }
});

app.patch('/api/users/:id', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;
    const d = req.body ?? {};

    const globalAdmin = isGlobalAdmin(auth);
    const moderator = isStructureModerator(auth);

    if (!globalAdmin && !moderator) {
      return res.status(403).json({
        error: 'Droit de modification des comptes insuffisant.'
      });
    }

    const result = await withUserTransaction(auth, async client => {
      const beforeResult = await client.query(
        `SELECT
          id, username, full_name, role, level,
          company_id, structure_id, department,
          active, signature_label
         FROM public.users
         WHERE id = $1
         FOR UPDATE`,
        [req.params.id]
      );

      if (!beforeResult.rowCount) {
        throw httpError('Utilisateur introuvable ou hors périmètre.', 404);
      }

      const before = beforeResult.rows[0];

      if (moderator) {
        if (
          before.company_id !== auth.company_id ||
          before.structure_id !== auth.structure_id ||
          before.role === 'admin' ||
          before.level === 'admin' ||
          before.level === 'moderator' ||
          before.level === 'qa'
        ) {
          throw httpError('Vous ne pouvez modifier que les comptes opérateurs de votre structure.', 403);
        }

        if (
          d.company_id !== undefined ||
          d.structure_id !== undefined ||
          d.department !== undefined ||
          d.role !== undefined ||
          d.level !== undefined
        ) {
          throw httpError('Le modérateur ne peut pas modifier l’entreprise, la structure ou les habilitations.', 403);
        }
      }

      const fullName = d.full_name === undefined
        ? before.full_name
        : normalizeText(d.full_name);

      const active = d.active === undefined
        ? before.active
        : d.active;

      const signatureLabel = d.signature_label === undefined
        ? before.signature_label
        : normalizeText(d.signature_label) || null;

      if (!fullName || fullName.length > 200) {
        throw httpError('Nom complet invalide.');
      }

      if (typeof active !== 'boolean') {
        throw httpError('Le statut du compte doit être actif ou inactif.');
      }

      let role = before.role;
      let level = before.level;
      let companyId = before.company_id;
      let structureId = before.structure_id;
      let department = before.department;

      if (globalAdmin) {
        role = d.role === undefined ? before.role : normalizeText(d.role);
        level = d.level === undefined ? before.level : normalizeText(d.level);

        if (role === 'admin' || level === 'admin') {
          throw httpError('La création ou modification d’un administrateur global n’est pas autorisée ici.', 403);
        }

        if (!['user', 'quality_assurance'].includes(role)) {
          throw httpError('Rôle utilisateur invalide.');
        }

        if (!['operator', 'verifier', 'moderator', 'qa'].includes(level)) {
          throw httpError('Niveau d’habilitation invalide.');
        }

        if ((level === 'qa') !== (role === 'quality_assurance')) {
          throw httpError('Le rôle Assurance qualité doit être associé au niveau AQ.');
        }

        companyId = d.company_id === undefined
          ? before.company_id
          : normalizeText(d.company_id);

        structureId = d.structure_id === undefined
          ? before.structure_id
          : normalizeText(d.structure_id);

        if (!companyId || !structureId) {
          throw httpError('Entreprise et structure obligatoires.');
        }

        const structureResult = await client.query(
          `SELECT id, company_id, name
           FROM public.structures
           WHERE id = $1
             AND company_id = $2
             AND active = true`,
          [structureId, companyId]
        );

        if (!structureResult.rowCount) {
          throw httpError('Structure introuvable ou inactive dans cette entreprise.');
        }

        department = structureResult.rows[0].name;
      }

      const password = d.password === undefined
        ? null
        : String(d.password);

      let passwordHash = null;

      if (password !== null) {
        if (!validatePassword(password)) {
          throw httpError(`Le nouveau mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`);
        }

        passwordHash = await argon2.hash(password, {
          type: argon2.argon2id,
          memoryCost: 19456,
          timeCost: 2,
          parallelism: 1
        });
      }

      const updatedResult = await client.query(
        `UPDATE public.users
         SET
           full_name = $2,
           role = $3,
           level = $4,
           company_id = $5,
           structure_id = $6,
           department = $7,
           active = $8,
           signature_label = $9,
           password_hash = COALESCE($10, password_hash),
           updated_at = now()
         WHERE id = $1
         RETURNING
           id, username, full_name, role, level,
           company_id, structure_id, department,
           active, signature_label`,
        [
          req.params.id,
          fullName,
          role,
          level,
          companyId,
          structureId,
          department,
          active,
          signatureLabel,
          passwordHash
        ]
      );

      await writeAudit(client, auth, {
        action: 'USER_UPDATED',
        table: 'users',
        id: req.params.id,
        companyId,
        department,
        summary: `Modification du compte ${before.username}`,
        oldValue: before,
        newValue: updatedResult.rows[0]
      });

      return updatedResult.rows[0];
    });

    res.json(result);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({
        error: 'Cet identifiant est déjà utilisé.'
      });
    }
    next(error);
  }
});

// ---------------------------------------------------------
// APPLICATION DATA
// ---------------------------------------------------------

app.get('/api/data', authenticate, async (req, res, next) => {
  try {
    const data = await withUserTransaction(req.auth, async client => {
      // Provisionne la structure de stock aux entreprises existantes sans doublon.
      const existingCompanies = await client.query(
        'SELECT id, name FROM public.companies WHERE active = true ORDER BY name'
      );
      for (const company of existingCompanies.rows) {
        const existingStockStructure = await client.query(
          'SELECT id FROM public.structures WHERE company_id = $1 AND name = $2 LIMIT 1',
          [company.id, 'Gestion de stock']
        );
        if (existingStockStructure.rowCount === 0) {
          const structureId = randomUUID();
          await client.query(
            'INSERT INTO public.structures(id, company_id, name, active) VALUES($1, $2, $3, true)',
            [structureId, company.id, 'Gestion de stock']
          );
          await writeAudit(client, req.auth, {
            action: 'STRUCTURE_CREATED',
            table: 'structures',
            id: structureId,
            companyId: company.id,
            summary: 'Ajout de la structure Gestion de stock',
            newValue: { name: 'Gestion de stock', company_name: company.name }
          });
        }
      }

      const [
        equipment,
        operations,
        users,
        companies,
        structures,
        auditEvents,
        registers,
        inventoryItems,
        inventoryMovements,
        inventoryMovementSignatures,
        operationEvents
      ] = await Promise.all([
        client.query('SELECT * FROM public.equipment ORDER BY code'),

        client.query(
          'SELECT * FROM public.operations ORDER BY system_entered_at DESC'
        ),

        client.query(
          `SELECT
            id, username, full_name, role, level,
            company_id, structure_id, department,
            active, signature_label
           FROM public.users
           ORDER BY full_name`
        ),

        client.query(
          'SELECT id, name, active FROM public.companies ORDER BY name'
        ),

        client.query(
          `SELECT id, company_id, name, active
           FROM public.structures
           ORDER BY company_id, name`
        ),

        client.query(
          'SELECT * FROM public.audit_events ORDER BY occurred_at DESC LIMIT 500'
        ),

        client.query(
          'SELECT * FROM public.register_definitions ORDER BY department, name'
        ),

        client.query(
          'SELECT * FROM public.inventory_items WHERE active = true ORDER BY name, lot_number'
        ),

        client.query(
          'SELECT * FROM public.inventory_movements ORDER BY declared_at DESC LIMIT 1000'
        ),

        client.query(
          'SELECT * FROM public.inventory_movement_signatures ORDER BY signed_at DESC LIMIT 3000'
        ),

        client.query(
          `SELECT e.*, o.department FROM public.operation_events e
           JOIN public.operations o ON o.id=e.operation_id
           ORDER BY e.declared_at DESC LIMIT 2000`
        )
      ]);

      return {
        equipment: equipment.rows.map(publicEquipment),
        entries: operations.rows.map(publicOperation),
        users: users.rows,
        companies: companies.rows,
        structures: structures.rows,
        audit_events: auditEvents.rows,
        registers: registers.rows,
        inventory_items: inventoryItems.rows,
        inventory_movements: inventoryMovements.rows,
        inventory_movement_signatures: inventoryMovementSignatures.rows,
        operation_events: operationEvents.rows
      };
    });

    res.json(data);
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// EQUIPMENT
// ---------------------------------------------------------

app.post('/api/equipment', authenticate, async (req, res, next) => {
  try {
    const d = req.body ?? {};
    const auth = req.auth;

    if (
      !(
        auth.level === 'admin' ||
        auth.level === 'verifier' ||
        auth.level === 'moderator'
      )
    ) {
      return res.status(403).json({
        error: 'Droit de gestion des équipements insuffisant.'
      });
    }

    const id = randomUUID();

    const row = await withUserTransaction(auth, async client => {
      const companyId = isGlobalAdmin(auth)
        ? String(d.company_id ?? '')
        : auth.company_id;

      const structureId = isGlobalAdmin(auth)
        ? String(d.structure_id ?? '')
        : auth.structure_id;

      const department = isGlobalAdmin(auth)
        ? String(d.department ?? '')
        : auth.department;

      if (
        !companyId ||
        !structureId ||
        !department ||
        !String(d.code ?? '').trim() ||
        !String(d.name ?? '').trim()
      ) {
        throw httpError('Entreprise, structure, codification et nom sont obligatoires.');
      }

      const structure = await client.query(
        `SELECT id, name
         FROM public.structures
         WHERE id = $1 AND company_id = $2 AND active = true`,
        [structureId, companyId]
      );

      if (!structure.rowCount) {
        throw httpError('Structure introuvable ou inactive.');
      }

      if (!isGlobalAdmin(auth) && structureId !== auth.structure_id) {
        throw httpError('Vous ne pouvez pas gérer les équipements d’une autre structure.', 403);
      }

      const result = await client.query(
        `INSERT INTO public.equipment(
          id, company_id, structure_id, department,
          code, name, equipment_type, location,
          manufacturer, serial, status, equipment_data
        )
        VALUES(
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, $12::jsonb
        )
        RETURNING *`,
        [
          id,
          companyId,
          structureId,
          structure.rows[0].name,
          String(d.code).trim(),
          String(d.name).trim(),
          d.equipment_type === 'measurement' ? 'measurement' : 'process',
          d.location || null,
          d.manufacturer || null,
          d.serial || null,
          d.status || 'Disponible',
          JSON.stringify(d)
        ]
      );

      await writeAudit(client, auth, {
        action: 'INSERT',
        table: 'equipment',
        id,
        companyId,
        summary: `Ajout équipement ${d.code} (${department})`,
        newValue: d,
        department
      });

      return publicEquipment(result.rows[0]);
    });

    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
});

app.put('/api/equipment/:id', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;
    const d = req.body ?? {};

    const row = await withUserTransaction(auth, async client => {
      const before = await client.query(
        'SELECT * FROM public.equipment WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );

      if (!before.rowCount) {
        throw httpError('Équipement introuvable.', 404);
      }

      const old = publicEquipment(before.rows[0]);

      const result = await client.query(
        `UPDATE public.equipment
         SET
           code = $2,
           name = $3,
           equipment_type = $4,
           location = $5,
           manufacturer = $6,
           serial = $7,
           status = $8,
           equipment_data = $9::jsonb,
           updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [
          req.params.id,
          d.code ?? old.code,
          d.name ?? old.name,
          d.equipment_type ?? old.equipment_type,
          d.location ?? old.location,
          d.manufacturer ?? old.manufacturer,
          d.serial ?? old.serial,
          d.status ?? old.status,
          JSON.stringify({ ...old, ...d })
        ]
      );

      await writeAudit(client, auth, {
        action: 'UPDATE',
        table: 'equipment',
        id: req.params.id,
        companyId: old.company_id,
        summary: `Modification équipement ${old.code}`,
        oldValue: old,
        newValue: d,
        department: old.department
      });

      return publicEquipment(result.rows[0]);
    });

    res.json(row);
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// OPERATIONS
// ---------------------------------------------------------

app.post('/api/operations', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;
    const d = req.body ?? {};

    const row = await withUserTransaction(auth, async client => {
      const eqResult = await client.query(
        'SELECT * FROM public.equipment WHERE id = $1',
        [d.equipment_id]
      );

      if (!eqResult.rowCount) {
        throw httpError('Équipement introuvable ou hors périmètre.', 404);
      }

      const eq = publicEquipment(eqResult.rows[0]);

      if (
        auth.level === 'qa' &&
        eq.equipment_type !== 'measurement'
      ) {
        throw httpError('L’AQ ne peut déclarer que des opérations sur les équipements de mesure.', 403);
      }

      if (
        ['Hors service', 'En maintenance', 'En attente de qualification']
          .includes(eq.status) &&
        String(d.type ?? '').toLowerCase().includes('utilisation')
      ) {
        throw httpError('Utilisation bloquée : statut équipement incompatible.', 409);
      }

      const start = new Date(d.operation_start_at ?? d.performed_at);

      if (!d.type || Number.isNaN(+start) || start > new Date()) {
        throw httpError('Type et date/heure de début valides obligatoires.');
      }

      if (d.late_entry && !String(d.late_justification ?? '').trim()) {
        throw httpError('La justification de saisie tardive est obligatoire.');
      }

      if (
        d.type === 'Nettoyage équipement' &&
        !['major', 'minor'].includes(d.cleaning_subtype)
      ) {
        throw httpError('La nature du nettoyage doit être sélectionnée.');
      }

      const id = randomUUID();
      const entered = new Date();
      const companyId = eq.company_id;

      const codeResult = await client.query(
        'SELECT public.next_operation_code($1, $2) AS code',
        [companyId, entered.toISOString()]
      );

      const code = codeResult.rows[0].code;

      const end = d.operation_end_at
        ? new Date(d.operation_end_at)
        : null;

      if (
        end &&
        (Number.isNaN(+end) || end < start || end > new Date())
      ) {
        throw httpError('Date/heure de fin invalide.');
      }

      const exempt = auth.level === 'qa' &&
        eq.equipment_type === 'measurement';

      const payload = {
        ...d,
        id,
        operation_code: code,
        company_id: companyId,
        department: eq.department,
        equipment_code: eq.code,
        equipment_name: eq.name,
        equipment_type: eq.equipment_type,
        realizer_name: auth.full_name,
        created_by_id: auth.user_id,
        created_by_name: auth.full_name,
        declared_by_id: auth.user_id,
        declared_by_name: auth.full_name,
        performed_at: start.toISOString(),
        operation_start_at: start.toISOString(),
        operation_end_at: end?.toISOString() ?? null,
        declaration_at: d.declaration_at ?? entered.toISOString(),
        system_entered_at: entered.toISOString(),
        created_at: entered.toISOString(),
        late_entry: !!d.late_entry,
        verification_exempt: exempt,
        status: exempt
          ? 'Réalisation signée – vérification non requise'
          : 'Brouillon',
        workflow_stage: exempt ? 'completed' : 'realization',
        equipment_status_before: eq.status,
        ...(exempt
          ? {
              realization_signed_at: entered.toISOString(),
              realization_signed_by_id: auth.user_id,
              realization_signed_by: auth.full_name,
              realization_comment: 'Opération réalisée par l’Assurance qualité sur un équipement de mesure – vérification non requise selon la règle V7.8.'
            }
          : {})
      };

      const result = await client.query(
        `INSERT INTO public.operations(
          id, company_id, structure_id, department, equipment_id,
          operation_code, declaration_at, system_entered_at,
          operation_start_at, operation_end_at, operation_duration_minutes,
          type, cleaning_subtype, description, product, batch,
          previous_product, previous_batch, previous_operation_id,
          previous_product_override, previous_product_override_reason,
          realizer_name, created_by_id, created_by_name,
          declared_by_id, declared_by_name, measured_value,
          observation, final_status, equipment_status_before,
          late_entry, late_justification, status, workflow_stage,
          verification_exempt, operation_data
        )
        VALUES(
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,
          $13,$14,$15,$16,$17,$18,$19,$20,$21,$22,
          $23,$24,$25,$26,$27,$28,$29,$30,$31,$32,
          $33,$34,$35,$36::jsonb
        )
        RETURNING *`,
        [
          id,
          companyId,
          eq.structure_id,
          eq.department,
          eq.id,
          code,
          payload.declaration_at,
          entered.toISOString(),
          start.toISOString(),
          end?.toISOString() ?? null,
          d.operation_duration_minutes ?? null,
          d.type,
          d.cleaning_subtype ?? null,
          d.description ?? null,
          d.product ?? null,
          d.batch ?? null,
          d.previous_product ?? null,
          d.previous_batch ?? null,
          d.previous_operation_id ?? null,
          !!d.previous_product_override,
          d.previous_product_override_reason ?? null,
          auth.full_name,
          auth.user_id,
          auth.full_name,
          auth.user_id,
          auth.full_name,
          d.measured_value ?? null,
          d.observation ?? null,
          d.final_status ?? null,
          eq.status,
          !!d.late_entry,
          d.late_justification ?? null,
          payload.status,
          payload.workflow_stage,
          exempt,
          JSON.stringify(payload)
        ]
      );

      if (exempt) {
        await client.query(
          `INSERT INTO public.operation_signatures(
            id, company_id, operation_id, signature_stage,
            signer_user_id, signer_name, signer_role,
            signed_at, comment, signature_meaning
          )
          VALUES(
            $1, $2, $3, 'realization',
            $4, $5, $6, $7, $8,
            'Attestation de réalisation AQ – vérification non requise'
          )`,
          [
            randomUUID(),
            companyId,
            id,
            auth.user_id,
            auth.full_name,
            auth.role,
            entered.toISOString(),
            payload.realization_comment
          ]
        );
      }

      await writeAudit(client, auth, {
        action: 'INSERT',
        table: 'operations',
        id,
        companyId,
        summary: `Déclaration ${d.type} – ${eq.department}`,
        newValue: payload,
        department: eq.department,
        operationCode: code
      });

      return publicOperation(result.rows[0]);
    });

    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// SIGNATURE WORKFLOW
// realization -> structure verification -> QA verification
// ---------------------------------------------------------

function canReviewDepartment(auth, op) {
  return auth.company_id === op.company_id &&
    (
      isQaUser(auth) ||
      (
        isVerifierUser(auth) &&
        auth.department === op.department
      )
    );
}

async function loadOperationForUpdate(client, id) {
  const result = await client.query(
    'SELECT * FROM public.operations WHERE id = $1 FOR UPDATE',
    [id]
  );

  if (!result.rowCount) {
    throw httpError('Opération introuvable ou hors périmètre.', 404);
  }

  return result.rows[0];
}

async function saveOperationData(client, row, patch, sqlPatch = {}) {
  const merged = {
    ...(row.operation_data ?? {}),
    ...patch
  };

  const columns = [
    'operation_data = $2::jsonb',
    'updated_at = now()'
  ];

  const values = [
    row.id,
    JSON.stringify(merged)
  ];

  for (const [column, value] of Object.entries(sqlPatch)) {
    values.push(value);
    columns.push(`${column} = $${values.length}`);
  }

  const result = await client.query(
    `UPDATE public.operations
     SET ${columns.join(', ')}
     WHERE id = $1
     RETURNING *`,
    values
  );

  return result.rows[0];
}

app.post('/api/operations/:id/sign', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;
    const stage = String(req.body?.stage ?? '');
    const comment = String(req.body?.comment ?? '').trim();
    const password = String(req.body?.password ?? '');
    if (!password || password.length > 1024) {
      return res.status(401).json({ error: 'Le mot de passe est obligatoire pour confirmer la signature.' });
    }
    const credential = await withUserTransaction(auth, async client => {
      const result = await client.query(
        'SELECT password_hash FROM public.users WHERE id = $1 AND active = true',
        [auth.user_id]
      );
      return result.rows[0] ?? null;
    });
    if (!credential?.password_hash || !(await argon2.verify(credential.password_hash, password))) {
      return res.status(401).json({ error: 'Mot de passe incorrect. Signature refusée.' });
    }

    if (
      !['realization', 'structure_verification', 'qa_verification']
        .includes(stage)
    ) {
      return res.status(400).json({
        error: 'Étape de signature invalide.'
      });
    }

    const updated = await withUserTransaction(auth, async client => {
      const op = await loadOperationForUpdate(client, req.params.id);

      if (op.status === 'Annulé') {
        throw httpError('Une opération annulée ne peut plus être signée.', 409);
      }

      const data = op.operation_data ?? {};
      const now = new Date().toISOString();

      let patch = {};
      let sqlPatch = {};
      const signatureRole = auth.role;

      if (stage === 'realization') {
        if (op.created_by_id !== auth.user_id) {
          throw httpError('Seul le déclarant peut signer la réalisation.', 403);
        }

        if (data.realization_signed_at || op.workflow_stage !== 'realization') {
          throw httpError('La réalisation a déjà été signée ou cette étape est fermée.', 409);
        }

        patch = {
          realization_signed_at: now,
          realization_signed_by_id: auth.user_id,
          realization_signed_by: auth.full_name,
          realization_comment: comment,
          status: 'En attente de vérification structure',
          workflow_stage: 'structure_review'
        };

        sqlPatch = {
          status: patch.status,
          workflow_stage: patch.workflow_stage
        };
      } else if (stage === 'structure_verification') {
        if (
          !isVerifierUser(auth) ||
          !canReviewDepartment(auth, op) ||
          isAdminUser(auth)
        ) {
          throw httpError('Droit de vérification de structure insuffisant.', 403);
        }

        if (
          op.verification_exempt ||
          !data.realization_signed_at ||
          data.verified_at ||
          op.workflow_stage !== 'structure_review'
        ) {
          throw httpError('L’opération n’est pas éligible à cette vérification.', 409);
        }

        if (data.realization_signed_by_id === auth.user_id) {
          throw httpError('Séparation des tâches : le réalisateur ne peut pas vérifier sa propre opération.', 403);
        }

        patch = {
          verified_at: now,
          verified_by_id: auth.user_id,
          verified_by: auth.full_name,
          verification_comment: comment,
          status: 'En attente de vérification AQ',
          workflow_stage: 'qa_review'
        };

        sqlPatch = {
          status: patch.status,
          workflow_stage: patch.workflow_stage
        };
      } else {
        if (!isQaUser(auth) || !canReviewDepartment(auth, op)) {
          throw httpError('Cette étape est réservée à l’Assurance qualité de l’entreprise.', 403);
        }

        if (
          op.verification_exempt ||
          !data.verified_at ||
          data.verified_by_qa_at ||
          op.workflow_stage !== 'qa_review'
        ) {
          throw httpError('La vérification de structure doit être terminée avant la vérification AQ.', 409);
        }

        if (
          [data.realization_signed_by_id, data.verified_by_id]
            .includes(auth.user_id)
        ) {
          throw httpError('Séparation des tâches : l’AQ ne peut pas valider une opération qu’elle a réalisée ou vérifiée.', 403);
        }

        patch = {
          verified_by_qa_at: now,
          verified_by_qa_id: auth.user_id,
          verified_by_qa: auth.full_name,
          qa_verification_comment: comment,
          status: 'Opération vérifiée AQ',
          workflow_stage: 'completed'
        };

        sqlPatch = {
          status: patch.status,
          workflow_stage: patch.workflow_stage
        };
      }

      const signatureResult = await client.query(
        `INSERT INTO public.operation_signatures(
          id, company_id, operation_id, signature_stage,
          signer_user_id, signer_name, signer_role,
          signed_at, comment, signature_meaning
        )
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (operation_id, signature_stage) DO NOTHING
        RETURNING id`,
        [
          randomUUID(),
          op.company_id,
          op.id,
          stage,
          auth.user_id,
          auth.full_name,
          signatureRole,
          now,
          comment || null,
          stage === 'realization'
            ? 'Attestation de réalisation'
            : stage === 'structure_verification'
              ? 'Vérification de structure'
              : 'Vérification finale Assurance qualité'
        ]
      );

      if (!signatureResult.rowCount) {
        throw httpError('Cette étape possède déjà une signature.', 409);
      }

      const saved = await saveOperationData(
        client,
        op,
        patch,
        sqlPatch
      );

      if (op.register_id) {
        await client.query(
          `UPDATE public.operation_events
           SET status = $2, workflow_stage = $3,
               event_data = event_data || jsonb_build_object(
                 'signature_' || $4,
                 jsonb_build_object('signer_id',$5,'signer_name',$6,'signed_at',$7,'comment',$8)
               )
           WHERE operation_id = $1 AND event_type = 'start'`,
          [op.id, patch.status, patch.workflow_stage, stage, auth.user_id, auth.full_name, now, comment || null]
        );
      }

      if (
        stage === 'qa_verification' &&
        op.type === 'Nettoyage équipement' &&
        op.cleaning_subtype === 'major'
      ) {
        await client.query(
          `UPDATE public.equipment
           SET
             status = 'Propre',
             clean_last_major_at = COALESCE($2, $3),
             clean_valid_until = $4,
             updated_at = now()
           WHERE id = $1`,
          [
            op.equipment_id,
            data.clean_last_major_at ?? null,
            op.operation_end_at,
            data.clean_valid_until ?? null
          ]
        );
      }

      await writeAudit(client, auth, {
        action: `SIGNATURE_${stage.toUpperCase()}`,
        table: 'operations',
        id: op.id,
        companyId: op.company_id,
        summary: `Signature ${stage} par ${auth.full_name}`,
        oldValue: { status: op.status },
        newValue: {
          ...patch,
          signature_stage: stage
        },
        department: op.department
      });

      return publicOperation(saved);
    });

    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// REJECTION
// ---------------------------------------------------------

app.post('/api/operations/:id/reject', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;
    const reason = String(req.body?.reason ?? '').trim();

    if (!reason) {
      return res.status(400).json({
        error: 'Le motif du retour est obligatoire.'
      });
    }

    const result = await withUserTransaction(auth, async client => {
      const op = await loadOperationForUpdate(client, req.params.id);

      if (
        !canReviewDepartment(auth, op) ||
        (!isQaUser(auth) && !isVerifierUser(auth)) ||
        isAdminUser(auth)
      ) {
        throw httpError('Droit de retour pour correction insuffisant.', 403);
      }

      const eligible =
        (
          op.workflow_stage === 'structure_review' &&
          isVerifierUser(auth) &&
          !isQaUser(auth)
        ) ||
        (
          op.workflow_stage === 'qa_review' &&
          isQaUser(auth)
        );

      if (
        !eligible ||
        op.status === 'Annulé' ||
        op.workflow_stage === 'completed'
      ) {
        throw httpError('Cette opération ne peut pas être retournée à cette étape.', 409);
      }

      const now = new Date().toISOString();

      const patch = {
        rejected_stage: op.status,
        rejected_at: now,
        rejected_by: auth.full_name,
        rejected_by_id: auth.user_id,
        rejection_reason: reason,
        status: 'Retourné pour correction',
        workflow_stage: 'correction'
      };

      const saved = await saveOperationData(
        client,
        op,
        patch,
        {
          status: patch.status,
          workflow_stage: patch.workflow_stage,
          rejected_stage: patch.rejected_stage,
          rejected_at: now,
          rejected_by: auth.full_name,
          rejected_by_id: auth.user_id,
          rejection_reason: reason
        }
      );

      await writeAudit(client, auth, {
        action: 'REJECT_RETURN_CORRECTION',
        table: 'operations',
        id: op.id,
        companyId: op.company_id,
        summary: `Retour pour correction par ${auth.full_name}`,
        oldValue: { status: op.status },
        newValue: patch,
        reason,
        department: op.department
      });

      return publicOperation(saved);
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// CORRECTION
// ---------------------------------------------------------

app.post('/api/operations/:id/correct', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;
    const d = req.body ?? {};
    const reason = String(d.reason ?? '').trim();

    if (!reason) {
      return res.status(400).json({
        error: 'La justification de correction est obligatoire.'
      });
    }

    const result = await withUserTransaction(auth, async client => {
      const op = await loadOperationForUpdate(client, req.params.id);
      const data = op.operation_data ?? {};

      const permitted =
        op.created_by_id === auth.user_id ||
        (
          isVerifierUser(auth) &&
          !isAdminUser(auth) &&
          auth.company_id === op.company_id &&
          auth.department === op.department
        );

      if (
        !permitted ||
        op.status !== 'Retourné pour correction' ||
        op.workflow_stage !== 'correction'
      ) {
        throw httpError('Droit de correction insuffisant ou opération non retournée.', 403);
      }

      const performed = d.operation_start_at ?? d.performed_at;

      if (
        !d.description?.trim() ||
        !performed ||
        Number.isNaN(Date.parse(performed)) ||
        Date.parse(performed) > Date.now()
      ) {
        throw httpError('Description et date/heure de réalisation corrigées valides obligatoires.');
      }

      const fields = [
        'description',
        'product',
        'batch',
        'measured_value',
        'observation',
        'operation_start_at',
        'operation_end_at'
      ];

      const oldValue = Object.fromEntries(
        fields.map(key => [
          key,
          key === 'operation_start_at'
            ? op.operation_start_at
            : (op[key] ?? data[key] ?? null)
        ])
      );

      const newValue = {
        description: d.description.trim(),
        product: d.product ?? op.product,
        batch: d.batch ?? op.batch,
        measured_value: d.measured_value ?? op.measured_value,
        observation: d.observation ?? op.observation,
        operation_start_at: new Date(performed).toISOString(),
        operation_end_at: d.operation_end_at ?? op.operation_end_at
      };

      if (
        newValue.operation_end_at &&
        (
          Date.parse(newValue.operation_end_at) <
            Date.parse(newValue.operation_start_at) ||
          Date.parse(newValue.operation_end_at) > Date.now()
        )
      ) {
        throw httpError('Date/heure de fin corrigée invalide.');
      }

      const correctionId = randomUUID();
      const now = new Date().toISOString();

      await client.query(
        `INSERT INTO public.operation_corrections(
          id, company_id, operation_id,
          corrected_by_user_id, corrected_by_name,
          corrected_at, reason, old_value,
          new_value, workflow_restarted
        )
        VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,true)`,
        [
          correctionId,
          op.company_id,
          op.id,
          auth.user_id,
          auth.full_name,
          now,
          reason,
          JSON.stringify(oldValue),
          JSON.stringify(newValue)
        ]
      );

      const history = Array.isArray(data.correction_history)
        ? data.correction_history
        : [];

      history.push({
        at: now,
        by: auth.full_name,
        by_id: auth.user_id,
        reason,
        old_value: oldValue,
        new_value: newValue
      });

      const patch = {
        ...newValue,
        performed_at: newValue.operation_start_at,
        correction_history: history,
        corrected_at: now,
        corrected_by: auth.full_name,
        realization_signed_at: null,
        realization_signed_by_id: null,
        realization_signed_by: null,
        realization_comment: null,
        verified_at: null,
        verified_by_id: null,
        verified_by: null,
        verification_comment: null,
        verified_by_qa_at: null,
        verified_by_qa_id: null,
        verified_by_qa: null,
        qa_verification_comment: null,
        rejected_at: null,
        rejected_by: null,
        rejected_by_id: null,
        rejection_reason: null,
        status: 'Brouillon',
        workflow_stage: 'realization'
      };

      const saved = await saveOperationData(
        client,
        op,
        patch,
        {
          description: newValue.description,
          product: newValue.product,
          batch: newValue.batch,
          measured_value: newValue.measured_value,
          observation: newValue.observation,
          operation_start_at: newValue.operation_start_at,
          operation_end_at: newValue.operation_end_at,
          status: 'Brouillon',
          workflow_stage: 'realization',
          corrected_at: now,
          corrected_by: auth.full_name,
          rejected_at: null,
          rejected_by: null,
          rejected_by_id: null,
          rejection_reason: null
        }
      );

      await writeAudit(client, auth, {
        action: 'OPERATION_CORRECTED',
        table: 'operations',
        id: op.id,
        companyId: op.company_id,
        summary: `Correction versionnée par ${auth.full_name}`,
        oldValue,
        newValue,
        reason,
        department: op.department
      });

      return publicOperation(saved);
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// CANCELLATION
// Only QA can cancel. Records are retained.
// ---------------------------------------------------------

app.post('/api/operations/:id/cancel', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth;
    const reason = String(req.body?.reason ?? '').trim();
    const detail = String(req.body?.detail ?? '').trim();

    if (!isQaUser(auth) || !reason) {
      return res.status(403).json({
        error: 'Seule l’Assurance qualité peut annuler une opération avec un motif.'
      });
    }

    const result = await withUserTransaction(auth, async client => {
      const op = await loadOperationForUpdate(client, req.params.id);

      if (op.status === 'Annulé') {
        throw httpError('Opération déjà annulée.', 409);
      }

      const data = op.operation_data ?? {};
      const now = new Date().toISOString();

      const patch = {
        status: 'Annulé',
        cancelled_at: now,
        cancelled_by_id: auth.user_id,
        cancelled_by: auth.full_name,
        cancellation_reason: reason,
        cancellation_detail: detail
      };

      const saved = await saveOperationData(
        client,
        op,
        patch,
        {
          status: 'Annulé',
          cancelled_at: now,
          cancelled_by_id: auth.user_id,
          cancelled_by: auth.full_name,
          cancellation_reason: reason,
          cancellation_detail: detail
        }
      );

      await client.query(
        `UPDATE public.operation_events
         SET status='Annulé', workflow_stage='cancelled',
             event_data=event_data || $2::jsonb
         WHERE operation_id=$1`,
        [op.id, JSON.stringify({cancelled_at:now,cancelled_by:auth.full_name,cancellation_reason:reason})]
      );

      if (
        op.type === 'Nettoyage équipement' &&
        op.cleaning_subtype === 'major' &&
        data.clean_last_major_at
      ) {
        await client.query(
          `UPDATE public.equipment
           SET
             status = $2,
             clean_last_major_at = NULL,
             clean_valid_until = NULL,
             updated_at = now()
           WHERE id = $1`,
          [
            op.equipment_id,
            data.equipment_status_before ?? 'Disponible'
          ]
        );
      } else if (op.final_status && data.equipment_status_before) {
        await client.query(
          `UPDATE public.equipment
           SET status = $2, updated_at = now()
           WHERE id = $1 AND status = $3`,
          [
            op.equipment_id,
            data.equipment_status_before,
            op.final_status
          ]
        );
      }

      await writeAudit(client, auth, {
        action: 'OPERATION_CANCELLED',
        table: 'operations',
        id: op.id,
        companyId: op.company_id,
        summary: `Annulation par Assurance qualité : ${reason}`,
        oldValue: { status: op.status },
        newValue: patch,
        reason,
        department: op.department
      });

      return publicOperation(saved);
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// LOGOUT
// ---------------------------------------------------------


// ---------------------------------------------------------
// CONFIGURABLE BUSINESS REGISTERS, EVENT END DECLARATIONS
// AND CENTRAL INVENTORY — development branch implementation
// ---------------------------------------------------------

function normalizeRegisterFields(fields) {
  if (!Array.isArray(fields) || fields.length < 1 || fields.length > 40) {
    throw httpError('Le registre doit contenir entre 1 et 40 champs.');
  }
  const keys = new Set();
  return fields.map((field, index) => {
    const key = normalizeText(field?.key).toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const label = normalizeText(field?.label);
    const type = String(field?.type ?? 'text');
    if (!key || key.length>80 || !label || label.length>120 || !['text','textarea','number','date','datetime-local','select','checkbox'].includes(type)) {
      throw httpError(`Définition du champ ${index + 1} invalide.`);
    }
    if (keys.has(key)) throw httpError('Les identifiants des champs doivent être uniques.');
    keys.add(key);
    const options = Array.isArray(field.options) ? field.options.map(normalizeText).filter(Boolean).slice(0,50) : [];
    if (type === 'select' && !options.length) throw httpError(`Ajoute au moins une option pour « ${label} ».`);
    return { key, label, type, required: !!field.required, options };
  });
}

function canManageRegister(auth, companyId, structureId) {
  if (isGlobalAdmin(auth)) return true;
  return isStructureModerator(auth) &&
    auth.company_id === companyId &&
    auth.structure_id === structureId;
}

function assertCompanyStructure(auth, companyId, structureId) {
  if (!companyId || !structureId) throw httpError('Entreprise et structure obligatoires.');
  if (!isGlobalAdmin(auth) && auth.company_id !== companyId) {
    throw httpError('Entreprise hors de votre périmètre.', 403);
  }
}

app.post('/api/registers', authenticate, async (req, res, next) => {
  try {
    const d = req.body ?? {};
    const name = normalizeText(d.name);
    const description = normalizeText(d.description);
    const mode = d.record_mode === 'A' ? 'A' : d.record_mode === 'B' ? 'B' : '';
    const fields = normalizeRegisterFields(d.fields);
    if (!name || name.length > 120 || description.length > 1000 || !mode) {
      throw httpError('Nom, description et mode A/B valides obligatoires.');
    }
    const created = await withUserTransaction(req.auth, async client => {
      assertCompanyStructure(req.auth, d.company_id, d.structure_id);
      if (!canManageRegister(req.auth, d.company_id, d.structure_id)) {
        throw httpError('Seul l’administrateur global ou le modérateur de cette structure peut configurer ses registres.', 403);
      }
      const structure = await client.query(
        'SELECT id, name FROM public.structures WHERE id=$1 AND company_id=$2 AND active=true',
        [d.structure_id, d.company_id]
      );
      if (!structure.rowCount) throw httpError('Structure introuvable.');
      const id = randomUUID();
      const result = await client.query(
        `INSERT INTO public.register_definitions
          (id, company_id, structure_id, department, name, description, record_mode, requires_equipment, fields, active, created_by_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,true,$10)
         RETURNING *`,
        [id,d.company_id,d.structure_id,structure.rows[0].name,name,description||null,mode,!!d.requires_equipment,JSON.stringify(fields),req.auth.user_id]
      );
      await writeAudit(client, req.auth, {action:'REGISTER_CREATED',table:'register_definitions',id,companyId:d.company_id,department:structure.rows[0].name,summary:`Création du registre métier « ${name} »`,newValue:result.rows[0]});
      return result.rows[0];
    });
    res.status(201).json(created);
  } catch (error) { next(error); }
});

app.patch('/api/registers/:id', authenticate, async (req, res, next) => {
  try {
    const updated = await withUserTransaction(req.auth, async client => {
      const found = await client.query('SELECT * FROM public.register_definitions WHERE id=$1 FOR UPDATE',[req.params.id]);
      if (!found.rowCount) throw httpError('Registre introuvable.',404);
      const old = found.rows[0], d = req.body ?? {};
      if (!canManageRegister(req.auth,old.company_id,old.structure_id)) throw httpError('Modification non autorisée.',403);
      const name = d.name === undefined ? old.name : normalizeText(d.name);
      const description = d.description === undefined ? old.description : normalizeText(d.description);
      const mode = d.record_mode === undefined ? old.record_mode : d.record_mode;
      const fields = d.fields === undefined ? old.fields : normalizeRegisterFields(d.fields);
      if (!name || name.length>120 || !['A','B'].includes(mode)) throw httpError('Paramètres du registre invalides.');
      const result = await client.query(
        `UPDATE public.register_definitions SET name=$2, description=$3, record_mode=$4, fields=$5::jsonb, requires_equipment=$6, active=$7, updated_at=now()
         WHERE id=$1 RETURNING *`,
        [old.id,name,description||null,mode,JSON.stringify(fields),d.requires_equipment===undefined?old.requires_equipment:!!d.requires_equipment,d.active===undefined?old.active:!!d.active]
      );
      await writeAudit(client,req.auth,{action:'REGISTER_UPDATED',table:'register_definitions',id:old.id,companyId:old.company_id,department:old.department,summary:`Modification du registre « ${name} »`,oldValue:old,newValue:result.rows[0]});
      return result.rows[0];
    });
    res.json(updated);
  } catch(error){next(error);}
});

app.post('/api/register-operations', authenticate, async (req,res,next) => {
  try {
    const d=req.body??{};
    if(req.auth.role==='viewer'||isQaUser(req.auth)) throw httpError('Ce profil ne peut pas déclarer une opération dans ce registre.',403);
    const result=await withUserTransaction(req.auth,async client=>{
      const reg=await client.query('SELECT * FROM public.register_definitions WHERE id=$1 AND active=true',[d.register_id]);
      if(!reg.rowCount) throw httpError('Registre métier introuvable ou inactif.',404);
      const r=reg.rows[0];
      if(!isGlobalAdmin(req.auth) && (req.auth.company_id!==r.company_id || req.auth.department!==r.department)) throw httpError('Registre hors de votre périmètre.',403);
      let equipment=null;
      if(r.requires_equipment){
        const eq=await client.query('SELECT id FROM public.equipment WHERE id=$1 AND company_id=$2 AND structure_id=$3',[d.equipment_id,r.company_id,r.structure_id]);
        if(!eq.rowCount) throw httpError('Ce registre exige un équipement actif de la même entreprise et de la même structure.');
        equipment=eq.rows[0].id;
      }
      const supplied=d.values&&typeof d.values==='object'&&!Array.isArray(d.values)?d.values:{};
      const fields=Array.isArray(r.fields)?r.fields:[];
      const values={};
      for(const field of fields){
        let value=supplied[field.key];
        if(field.required && (value===undefined || value===null || String(value).trim()==='' || (field.type==='checkbox'&&value!==true&&value!=='true'&&value!=='on'))) throw httpError(`Le champ « ${field.label} » est obligatoire.`);
        if(value===undefined||value===null||value==='') { values[field.key]=null; continue; }
        if(field.type==='select' && !field.options.includes(String(value))) throw httpError(`Valeur non autorisée pour « ${field.label} ».`);
        if(field.type==='number'){
          if(!Number.isFinite(Number(value))) throw httpError(`Valeur numérique invalide pour « ${field.label} ».`);
          value=Number(value);
        }else if(field.type==='checkbox'){
          value=value===true||value==='true'||value==='on';
        }else{
          value=String(value).trim();
          if(value.length>5000) throw httpError(`Le champ « ${field.label} » dépasse 5 000 caractères.`);
          if(['date','datetime-local'].includes(field.type)&&Number.isNaN(new Date(value).getTime())) throw httpError(`Date invalide pour « ${field.label} ».`);
        }
        values[field.key]=value;
      }
      const start=new Date(d.event_at??d.operation_start_at??'');
      if(Number.isNaN(+start)||start>new Date()) throw httpError('Date et heure de début valides obligatoires.');
      const id=randomUUID(),now=new Date().toISOString();
      const code=(await client.query('SELECT public.next_operation_code($1,$2) AS code',[r.company_id,now])).rows[0].code;
      const payload={...values,register_name:r.name,register_description:r.description,register_fields_snapshot:fields,record_mode:r.record_mode,realizer_name:req.auth.full_name,created_by_id:req.auth.user_id,created_by_name:req.auth.full_name,declared_by_id:req.auth.user_id,declared_by_name:req.auth.full_name,operation_start_at:start.toISOString(),operation_end_at:null};
      const op=await client.query(
        `INSERT INTO public.operations
          (id,company_id,structure_id,department,equipment_id,register_id,record_mode,operation_code,declaration_at,system_entered_at,operation_start_at,type,description,realizer_name,created_by_id,created_by_name,declared_by_id,declared_by_name,status,workflow_stage,operation_data)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'Brouillon','realization',$19::jsonb)
         RETURNING *`,
        [id,r.company_id,r.structure_id,r.department,equipment,r.id,r.record_mode,code,now,now,start.toISOString(),r.name,normalizeText(d.description)||r.description||r.name,req.auth.full_name,req.auth.user_id,req.auth.full_name,req.auth.user_id,req.auth.full_name,JSON.stringify(payload)]
      );
      const eventId=randomUUID();
      await client.query(
        `INSERT INTO public.operation_events(id,company_id,operation_id,event_type,event_at,declared_by_id,declared_by_name,description,status,workflow_stage,event_data)
         VALUES($1,$2,$3,'start',$4,$5,$6,$7,'Brouillon','realization',$8::jsonb)`,
        [eventId,r.company_id,id,start.toISOString(),req.auth.user_id,req.auth.full_name,normalizeText(d.description)||r.name,JSON.stringify({values,register_name:r.name,register_fields_snapshot:fields,record_mode:r.record_mode})]
      );
      await writeAudit(client,req.auth,{action:'REGISTER_OPERATION_CREATED',table:'operations',id,companyId:r.company_id,department:r.department,operationCode:code,summary:`Déclaration « ${r.name} » – ${code}`,newValue:{register_id:r.id,record_mode:r.record_mode,values,event_id:eventId}});
      return publicOperation(op.rows[0]);
    });
    res.status(201).json(result);
  }catch(error){next(error);}
});

app.post('/api/operations/:id/end-event', authenticate, async (req,res,next)=>{
  try{
    const event=await withUserTransaction(req.auth,async client=>{
      const op=await loadOperationForUpdate(client,req.params.id);
      if(op.status==='Annulé') throw httpError('La fin ne peut plus être ajoutée à une opération annulée.',409);
      if(!isGlobalAdmin(req.auth)&&(req.auth.company_id!==op.company_id||req.auth.department!==op.department)) throw httpError('Opération hors de votre périmètre.',403);
      if(!isGlobalAdmin(req.auth)&&op.created_by_id!==req.auth.user_id&&req.auth.level!=='moderator') throw httpError('La déclaration de fin est réservée au déclarant initial ou à un modérateur habilité.',403);
      const startSignature=await client.query("SELECT id FROM public.operation_signatures WHERE operation_id=$1 AND signature_stage='realization' LIMIT 1",[op.id]);
      if(!startSignature.rowCount) throw httpError('La réalisation du début doit être signée avant de déclarer la fin.',409);
      if(op.operation_end_at) throw httpError('Une date de fin est déjà déclarée. Toute correction doit passer par une procédure tracée.',409);
      const eventAt=new Date(req.body?.event_at??'');
      if(Number.isNaN(+eventAt)||eventAt<new Date(op.operation_start_at)||eventAt>new Date()) throw httpError('La date de fin doit être comprise entre le début et maintenant.');
      const id=randomUUID();
      const result=await client.query(
        `INSERT INTO public.operation_events(id,company_id,operation_id,event_type,event_at,declared_by_id,declared_by_name,description,status,workflow_stage,event_data)
         VALUES($1,$2,$3,'end',$4,$5,$6,$7,'Brouillon','realization',$8::jsonb) RETURNING *`,
        [id,op.company_id,op.id,eventAt.toISOString(),req.auth.user_id,req.auth.full_name,normalizeText(req.body?.description)||'Déclaration de fin',JSON.stringify({record_mode:op.record_mode||'B'})]
      );
      await writeAudit(client,req.auth,{action:'OPERATION_END_DECLARED',table:'operation_events',id,companyId:op.company_id,department:op.department,summary:`Fin déclarée pour ${op.operation_code}`,newValue:{event_at:eventAt.toISOString(),record_mode:op.record_mode||'B'}});
      return result.rows[0];
    });
    res.status(201).json(event);
  }catch(error){next(error);}
});

app.post('/api/operation-events/:id/sign', authenticate, async(req,res,next)=>{
  try{
    const stage=String(req.body?.stage??''),password=String(req.body?.password??''),comment=normalizeText(req.body?.comment);
    if(!password) throw httpError('Mot de passe obligatoire pour signer.',401);
    if(!['realization','structure_verification','qa_verification'].includes(stage)) throw httpError('Étape de signature invalide.');
    const credential=await withUserTransaction(req.auth,async client=>(await client.query('SELECT password_hash FROM public.users WHERE id=$1 AND active=true',[req.auth.user_id])).rows[0]);
    if(!credential?.password_hash||!(await argon2.verify(credential.password_hash,password))) throw httpError('Mot de passe incorrect.',401);
    const updated=await withUserTransaction(req.auth,async client=>{
      const found=await client.query(`SELECT e.*,o.department,o.status AS operation_status,o.workflow_stage AS operation_stage,o.equipment_id,o.type,o.cleaning_subtype,o.cleaning_validity_days,o.operation_data FROM public.operation_events e JOIN public.operations o ON o.id=e.operation_id WHERE e.id=$1 FOR UPDATE OF e`,[req.params.id]);
      if(!found.rowCount) throw httpError('Événement introuvable.',404);
      const e=found.rows[0];
      if(e.company_id!==req.auth.company_id&&!isGlobalAdmin(req.auth)) throw httpError('Événement hors périmètre.',403);
      if(e.status==='Annulé'||e.operation_status==='Annulé') throw httpError('Événement ou opération annulé : signature interdite.',409);
      const previous=await client.query('SELECT signature_stage,signer_user_id FROM public.operation_event_signatures WHERE operation_event_id=$1',[e.id]);
      const stages=previous.rows.map(x=>x.signature_stage);
      const realization=previous.rows.find(x=>x.signature_stage==='realization');
      const structure=previous.rows.find(x=>x.signature_stage==='structure_verification');
      if(stage==='realization'){
        if(e.declared_by_id!==req.auth.user_id||stages.includes(stage)) throw httpError('Seul le déclarant peut signer cette réalisation.',403);
      }else if(stage==='structure_verification'){
        if(!isVerifierUser(req.auth)||isAdminUser(req.auth)||req.auth.department!==e.department||!realization||stages.includes(stage)) throw httpError('Vérification réservée au superviseur habilité de la structure.',403);
        if(realization.signer_user_id===req.auth.user_id) throw httpError('Séparation des tâches : auto-vérification interdite.',403);
      }else{
        if(!isQaUser(req.auth)||!structure||stages.includes(stage)) throw httpError('Vérification finale réservée à l’Assurance qualité après vérification structure.',403);
        if(previous.rows.some(x=>x.signer_user_id===req.auth.user_id)) throw httpError('Séparation des tâches : l’AQ ne peut signer un événement déjà réalisé ou vérifié par elle.',403);
      }
      const now=new Date().toISOString();
      await client.query(`INSERT INTO public.operation_event_signatures(id,company_id,operation_event_id,signature_stage,signer_user_id,signer_name,signer_role,signed_at,comment,signature_meaning)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
       [randomUUID(),e.company_id,e.id,stage,req.auth.user_id,req.auth.full_name,req.auth.role,now,comment||null,stage==='realization'?'Attestation de déclaration':stage==='structure_verification'?'Vérification par le superviseur de structure':'Vérification finale Assurance qualité']);
      const nextStage=stage==='realization'?'structure_verification':stage==='structure_verification'?'qa_verification':'completed';
      const status=stage==='realization'?'En attente de vérification structure':stage==='structure_verification'?'En attente de vérification AQ':'Événement vérifié AQ';
      await client.query(
        `UPDATE public.operation_events SET status=$2,workflow_stage=$3,
         event_data=event_data || jsonb_build_object(
           'signature_' || $4,
           jsonb_build_object('signer_id',$5,'signer_name',$6,'signed_at',$7,'comment',$8)
         ) WHERE id=$1`,
        [e.id,status,nextStage,stage,req.auth.user_id,req.auth.full_name,now,comment||null]
      );
      if(stage==='qa_verification'&&e.event_type==='end'){
        await client.query('UPDATE public.operations SET operation_end_at=$2,updated_at=now() WHERE id=$1',[e.operation_id,e.event_at]);
        if(e.type==='Nettoyage équipement'&&e.cleaning_subtype==='major'&&e.equipment_id){
          const days=Math.max(1,Math.min(365,Number(e.cleaning_validity_days??e.operation_data?.cleaning_validity_days??7)||7));
          const validUntil=new Date(e.event_at);validUntil.setDate(validUntil.getDate()+days);validUntil.setHours(23,59,59,999);
          await client.query(`UPDATE public.equipment SET status='Propre',clean_last_major_at=$2,clean_valid_until=$3,updated_at=now() WHERE id=$1`,[e.equipment_id,e.event_at,validUntil.toISOString()]);
        }
      }
      await writeAudit(client,req.auth,{action:`EVENT_SIGNATURE_${stage.toUpperCase()}`,table:'operation_events',id:e.id,companyId:e.company_id,department:e.department,summary:`Signature ${stage} sur événement ${e.event_type}`,newValue:{stage,status,signer:req.auth.full_name}});
      return {id:e.id,status,workflow_stage:nextStage};
    });
    res.json(updated);
  }catch(error){next(error);}
});

// ---------------------------------------------------------
// CENTRAL INVENTORY — stock belongs to the dedicated structure
// ---------------------------------------------------------

app.post('/api/inventory/items',authenticate,async(req,res,next)=>{
  try{
    const d=req.body??{},name=normalizeText(d.name),code=normalizeText(d.code),unit=normalizeText(d.unit),minimum=Number(d.minimum_quantity??0);
    if(req.auth.role==='viewer'||isQaUser(req.auth)) throw httpError('Création d’article réservée à la Gestion de stock.',403);
    if(!name||!code||!unit||name.length>180||code.length>80||unit.length>30) throw httpError('Code, désignation et unité obligatoires (longueurs maximales : 80/180/30).');
    if(!Number.isFinite(minimum)||minimum<0) throw httpError('Le seuil minimum doit être un nombre positif ou nul.');
    if(d.expiry_date&&Number.isNaN(new Date(d.expiry_date).getTime())) throw httpError('Date de péremption invalide.');
    const item=await withUserTransaction(req.auth,async client=>{
      if(!isGlobalAdmin(req.auth)&&(!req.auth.company_id||req.auth.department!=='Gestion de stock')) throw httpError('Création d’article réservée à la Gestion de stock.',403);
      const companyId=isGlobalAdmin(req.auth)?d.company_id:req.auth.company_id;
      if(!companyId) throw httpError('Entreprise obligatoire.');
      const id=randomUUID();
      const result=await client.query(
        `INSERT INTO public.inventory_items(id,company_id,code,name,category,unit,lot_number,expiry_date,quantity,minimum_quantity,location,item_data,created_by_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,0,$9,$10,$11::jsonb,$12) RETURNING *`,
        [id,companyId,code,name,normalizeText(d.category)||null,unit,normalizeText(d.lot_number)||null,d.expiry_date||null,minimum,normalizeText(d.location)||null,JSON.stringify(d.item_data||{}),req.auth.user_id]
      );
      await writeAudit(client,req.auth,{action:'INVENTORY_ITEM_CREATED',table:'inventory_items',id,companyId,summary:`Création article stock ${code} – ${name}`,newValue:result.rows[0]});
      return result.rows[0];
    });
    res.status(201).json(item);
  }catch(error){next(error);}
});

app.post('/api/inventory/movements',authenticate,async(req,res,next)=>{
  try{
    const d=req.body??{},quantity=Number(d.quantity);
    if(req.auth.role==='viewer'||isQaUser(req.auth)) throw httpError('Ce profil ne peut pas déclarer un mouvement de stock.',403);
    if(!['reception','issue','return','adjustment'].includes(d.movement_type)||!Number.isFinite(quantity)||quantity<=0||quantity>1000000000000) throw httpError('Type de mouvement et quantité positive valide obligatoires.');
    if(!normalizeText(d.reason)||normalizeText(d.reason).length>1000) throw httpError('Le motif du mouvement est obligatoire (1 000 caractères maximum).');
    if(d.movement_type==='adjustment'&&!['increase','decrease'].includes(d.adjustment_direction)) throw httpError('Le sens de l’ajustement doit être précisé.');
    const movement=await withUserTransaction(req.auth,async client=>{
      const item=(await client.query('SELECT * FROM public.inventory_items WHERE id=$1 AND active=true',[d.item_id])).rows[0];
      if(!item) throw httpError('Article introuvable.',404);
      if(!isGlobalAdmin(req.auth)&&req.auth.company_id!==item.company_id) throw httpError('Article hors entreprise.',403);
      if(isQaUser(req.auth)) throw httpError('L’Assurance qualité intervient uniquement à l’étape de vérification finale.',403);
      if(!isGlobalAdmin(req.auth)&&req.auth.department!=='Gestion de stock'){
        if(!['issue','return'].includes(d.movement_type)) throw httpError('Les autres structures peuvent uniquement déclarer une sortie ou un retour vers le stock.',403);
        const own=(await client.query('SELECT id FROM public.structures WHERE company_id=$1 AND name=$2 AND active=true',[item.company_id,req.auth.department])).rows[0];
        const stock=(await client.query('SELECT id FROM public.structures WHERE company_id=$1 AND name=$2 AND active=true',[item.company_id,'Gestion de stock'])).rows[0];
        if(!own||!stock) throw httpError('Structure source ou Gestion de stock introuvable.',409);
        if(d.movement_type==='issue'&&(d.source_structure_id!==stock.id||d.destination_structure_id!==own.id)) throw httpError('Une sortie doit partir de Gestion de stock vers votre structure.',403);
        if(d.movement_type==='return'&&(d.source_structure_id!==own.id||d.destination_structure_id!==stock.id)) throw httpError('Un retour doit partir de votre structure vers Gestion de stock.',403);
      }
      if(d.movement_type==='adjustment'&&!isGlobalAdmin(req.auth)&&req.auth.department!=='Gestion de stock') throw httpError('Ajustement réservé à l’administrateur ou à la Gestion de stock.',403);
      if(!isGlobalAdmin(req.auth)&&req.auth.department==='Gestion de stock'){
        const stock=(await client.query("SELECT id FROM public.structures WHERE company_id=$1 AND name='Gestion de stock' AND active=true",[item.company_id])).rows[0];
        if(!stock) throw httpError('Structure Gestion de stock introuvable.',409);
        if(d.movement_type==='reception'&&d.destination_structure_id!==stock.id) throw httpError('Une réception doit être affectée à la structure Gestion de stock.',400);
        if(d.movement_type==='issue'&&(d.source_structure_id!==stock.id||!d.destination_structure_id||d.destination_structure_id===stock.id)) throw httpError('Une sortie doit partir du stock central vers une autre structure.',400);
        if(d.movement_type==='return'&&(d.destination_structure_id!==stock.id||!d.source_structure_id||d.source_structure_id===stock.id)) throw httpError('Un retour doit provenir d’une autre structure vers le stock central.',400);
        if(d.movement_type==='adjustment'&&(d.source_structure_id||d.destination_structure_id)) throw httpError('Un ajustement de stock ne doit pas être affecté à une structure destinataire.',400);
      }
      const id=randomUUID();
      const result=await client.query(
       `INSERT INTO public.inventory_movements(id,company_id,item_id,movement_type,quantity,unit,source_structure_id,destination_structure_id,reference,reason,declared_by_id,declared_by_name,status,movement_data)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'Brouillon',$13::jsonb) RETURNING *`,
       [id,item.company_id,item.id,d.movement_type,quantity,item.unit,d.source_structure_id||null,d.destination_structure_id||null,normalizeText(d.reference)||null,normalizeText(d.reason)||null,req.auth.user_id,req.auth.full_name,JSON.stringify({declared_department:req.auth.department,adjustment_delta:d.movement_type==='adjustment'?(d.adjustment_direction==='decrease'?-quantity:quantity):null})]
      );
      await writeAudit(client,req.auth,{action:'INVENTORY_MOVEMENT_DECLARED',table:'inventory_movements',id,companyId:item.company_id,summary:`Mouvement ${d.movement_type} de ${quantity} ${item.unit} – ${item.code}`,newValue:result.rows[0]});
      return result.rows[0];
    });
    res.status(201).json(movement);
  }catch(error){next(error);}
});

app.post('/api/inventory/movements/:id/sign',authenticate,async(req,res,next)=>{
  try{
    const stage=String(req.body?.stage??''),password=String(req.body?.password??''),comment=normalizeText(req.body?.comment);
    if(!password) throw httpError('Mot de passe obligatoire.',401);
    if(!['realization','structure_verification','qa_verification'].includes(stage)) throw httpError('Étape invalide.');
    const credential=await withUserTransaction(req.auth,async client=>(await client.query('SELECT password_hash FROM public.users WHERE id=$1 AND active=true',[req.auth.user_id])).rows[0]);
    if(!credential?.password_hash||!(await argon2.verify(credential.password_hash,password))) throw httpError('Mot de passe incorrect.',401);
    const result=await withUserTransaction(req.auth,async client=>{
      const found=await client.query('SELECT * FROM public.inventory_movements WHERE id=$1 FOR UPDATE',[req.params.id]);
      if(!found.rowCount) throw httpError('Mouvement introuvable.',404);
      const m=found.rows[0];
      if(m.company_id!==req.auth.company_id&&!isGlobalAdmin(req.auth)) throw httpError('Mouvement hors périmètre.',403);
      const item=(await client.query('SELECT * FROM public.inventory_items WHERE id=$1 FOR UPDATE',[m.item_id])).rows[0];
      const sigs=await client.query('SELECT * FROM public.inventory_movement_signatures WHERE movement_id=$1',[m.id]);
      const prior=sigs.rows,real=prior.find(x=>x.signature_stage==='realization'),sup=prior.find(x=>x.signature_stage==='structure_verification');
      if(stage==='realization'){
        if(m.declared_by_id!==req.auth.user_id||real) throw httpError('Seul le déclarant peut signer la réalisation.',403);
      }else if(stage==='structure_verification'){
        if(!isVerifierUser(req.auth)||isAdminUser(req.auth)||req.auth.department!=='Gestion de stock'||!real||sup) throw httpError('Vérification réservée au superviseur de la Gestion de stock.',403);
        if(real.signer_user_id===req.auth.user_id) throw httpError('Auto-vérification interdite.',403);
      }else{
        if(!isQaUser(req.auth)||!sup||prior.some(x=>x.signature_stage==='qa_verification')) throw httpError('Vérification finale réservée à l’AQ.',403);
        if(prior.some(x=>x.signer_user_id===req.auth.user_id)) throw httpError('Séparation des tâches : signature précédente déjà réalisée par ce compte.',403);
      }
      const quantityBefore=Number(item.quantity);
      let quantityAfter=quantityBefore,delta=0;
      if(stage==='qa_verification'){
        delta=m.movement_type==='reception'||m.movement_type==='return'?Number(m.quantity):m.movement_type==='issue'?-Number(m.quantity):Number(m.movement_data?.adjustment_delta??0);
        quantityAfter=quantityBefore+delta;
        if(quantityAfter<0) throw httpError('Stock insuffisant : validation refusée afin d’éviter un solde négatif.',409);
        await client.query('UPDATE public.inventory_items SET quantity=$2,updated_at=now() WHERE id=$1',[item.id,quantityAfter]);
      }
      const now=new Date().toISOString();
      await client.query(`INSERT INTO public.inventory_movement_signatures(id,company_id,movement_id,signature_stage,signer_user_id,signer_name,signer_role,signed_at,comment,signature_meaning)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
       [randomUUID(),m.company_id,m.id,stage,req.auth.user_id,req.auth.full_name,req.auth.role,now,comment||null,stage==='realization'?'Attestation de déclaration du mouvement':stage==='structure_verification'?'Vérification du mouvement par la Gestion de stock':'Approbation finale Assurance qualité']);
      const status=stage==='realization'?'En attente de vérification stock':stage==='structure_verification'?'En attente de vérification AQ':'Mouvement vérifié AQ';
      await client.query('UPDATE public.inventory_movements SET status=$2,verified_by_id=CASE WHEN $3 THEN $4 ELSE verified_by_id END,verified_by_name=CASE WHEN $3 THEN $5 ELSE verified_by_name END,verified_at=CASE WHEN $3 THEN $6 ELSE verified_at END WHERE id=$1',[m.id,status,stage==='qa_verification',req.auth.user_id,req.auth.full_name,now]);
      await writeAudit(client,req.auth,{action:`INVENTORY_MOVEMENT_SIGNATURE_${stage.toUpperCase()}`,table:'inventory_movements',id:m.id,companyId:m.company_id,summary:`Signature ${stage} sur mouvement stock`,oldValue:stage==='qa_verification'?{stock_quantity:quantityBefore}:null,newValue:{status,stage,movement_quantity:Number(m.quantity),stock_quantity_after:quantityAfter}});
      return {id:m.id,status,quantity_before:quantityBefore,quantity_after:quantityAfter};
    });
    res.json(result);
  }catch(error){next(error);}
});

app.post('/api/logout', authenticate, async (req, res, next) => {
  try {
    const tokenHash = hashToken(req.cookies[cookieName]);

    await pool.query(
      `UPDATE public.user_sessions
       SET revoked_at = now()
       WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash]
    );

    clearSessionCookie(res);
    res.json({ authenticated: false });
  } catch (error) {
    next(error);
  }
});

// ---------------------------------------------------------
// ERROR HANDLER
// ---------------------------------------------------------

app.use((err, _req, res, _next) => {
  console.error('E-Logbook API error:', err?.message ?? 'unknown');

  const status = Number.isInteger(err?.status)
    ? err.status
    : 500;

  res.status(status).json({
    error: status === 500
      ? 'Erreur interne du serveur.'
      : err.message
  });
});

export default app;

if (
  process.env.NODE_ENV !== 'production' &&
  process.env.RUN_LOCAL === '1'
) {
  const port = Number(process.env.PORT ?? 3000);

  app.listen(port, () => {
    console.log(`E-Logbook API listening on ${port}`);
  });
}
