import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import pg from 'pg';
import argon2 from 'argon2';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

const { Pool } = pg;
const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const cookieName = 'elogbook_session';
const sessionDays = 8;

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

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
const bootstrapLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 3, standardHeaders: 'draft-7', legacyHeaders: false });

function hashToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const aa = Buffer.from(a); const bb = Buffer.from(b);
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
  res.clearCookie(cookieName, { httpOnly: true, secure: isProduction, sameSite: 'strict', path: '/' });
}
function requireSameOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin) return next();

  let parsedOrigin;
  try { parsedOrigin = new URL(origin); }
  catch { return res.status(403).json({ error: 'Origine non autorisée.' }); }

  const forwardedHost = req.get('x-forwarded-host')?.split(',')[0].trim();
  const requestHost = (forwardedHost || req.get('host') || '').toLowerCase();
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0].trim();
  const requestProto = (forwardedProto || req.protocol || '').toLowerCase();
  const sameRequestOrigin = parsedOrigin.host.toLowerCase() === requestHost
    && parsedOrigin.protocol === `${requestProto}:`;
  const configuredOrigin = origin === process.env.APP_ORIGIN;

  // APP_ORIGIN provides an explicit allow-list entry. The same-host check also
  // supports Vercel's per-deployment Preview URLs without weakening CSRF checks.
  if (!configuredOrigin && !sameRequestOrigin) {
    return res.status(403).json({ error: 'Origine non autorisée.' });
  }
  next();
}
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return requireSameOrigin(req, res, next);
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

// The owner connection is used only server-side to resolve a session. All normal
// application queries switch to the non-owner, NOLOGIN role protected by RLS.
async function authenticate(req, res, next) {
  const token = req.cookies?.[cookieName];
  if (!token || token.length < 40 || token.length > 200) return res.status(401).json({ error: 'Session requise.' });
  try {
    const tokenHash = hashToken(token);
    const identity = await withTransaction(async client => {
      const found = await client.query(
        `SELECT s.id AS session_id, s.user_id, u.username, u.full_name, u.role, u.level,
                u.company_id, u.department, u.active
           FROM public.user_sessions s
           JOIN public.users u ON u.id=s.user_id
          WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.active=true
          LIMIT 1`, [tokenHash]
      );
      if (!found.rowCount) return null;
      const user = found.rows[0];
      await client.query('SET LOCAL ROLE elogbook_app');
      await client.query(
        `SELECT set_config('app.user_id',$1,true),
                set_config('app.company_id',$2,true),
                set_config('app.department',$3,true),
                set_config('app.level',$4,true),
                set_config('app.role',$5,true)`,
        [user.user_id, user.company_id ?? '', user.department ?? '', user.level ?? '', user.role ?? '']
      );
      await client.query('UPDATE public.user_sessions SET last_seen_at=now() WHERE id=$1', [user.session_id]);
      return user;
    });
    if (!identity) return res.status(401).json({ error: 'Session expirée ou invalide.' });
    req.auth = identity;
    next();
  } catch (error) {
    next(error);
  }
}

app.get('/api/health', async (_req, res) => {
  try {
    const r = await pool.query('SELECT 1 AS db_ok');
    res.json({ status: 'ok', database: r.rows[0].db_ok === 1, api: 'E-Logbook GMP V7.8' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

// One-time bootstrap: create the first company and global administrator.
// Configure BOOTSTRAP_SECRET in the hosting provider, use this endpoint once,
// then remove that environment variable and redeploy.
app.post('/api/bootstrap', bootstrapLimiter, async (req, res, next) => {
  try {
    const supplied = req.get('x-bootstrap-secret');
    if (!process.env.BOOTSTRAP_SECRET || !safeEqual(supplied, process.env.BOOTSTRAP_SECRET)) {
      return res.status(403).json({ error: 'Autorisation de configuration refusée.' });
    }
    const { companyName, adminUsername, adminFullName, adminPassword } = req.body ?? {};
    if (![companyName, adminUsername, adminFullName, adminPassword].every(v => typeof v === 'string' && v.trim())) {
      return res.status(400).json({ error: 'Tous les champs sont obligatoires.' });
    }
    if (adminPassword.length < 14) return res.status(400).json({ error: 'Le mot de passe initial doit contenir au moins 14 caractères.' });
    const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
    const created = await withTransaction(async client => {
      const count = await client.query('SELECT (SELECT count(*) FROM public.users) AS users, (SELECT count(*) FROM public.companies) AS companies');
      if (Number(count.rows[0].users) !== 0 || Number(count.rows[0].companies) !== 0) {
        const error = new Error('Le système a déjà été initialisé.'); error.status = 409; throw error;
      }
      const companyId = randomUUID(); const adminId = randomUUID();
      await client.query('INSERT INTO public.companies(id,name,active) VALUES($1,$2,true)', [companyId, companyName.trim()]);
      await client.query(
        `INSERT INTO public.users(id,username,password_hash,full_name,role,level,company_id,structure_id,department,active)
         VALUES($1,lower($2),$3,$4,'admin','admin',NULL,NULL,'Toutes les structures',true)`,
        [adminId, adminUsername.trim(), passwordHash, adminFullName.trim()]
      );
      return { companyId, adminId };
    });
    res.status(201).json({ status: 'initialized', companyId: created.companyId, adminId: created.adminId, message: 'Compte administrateur initial créé. Supprimez maintenant BOOTSTRAP_SECRET de la configuration.' });
  } catch (error) { next(error); }
});

app.post('/api/login', loginLimiter, async (req, res, next) => {
  try {
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!username || !password || username.length > 120 || password.length > 1024) return res.status(400).json({ error: 'Identifiant ou mot de passe incorrect.' });
    const result = await pool.query(
      `SELECT id, username, password_hash, active FROM public.users WHERE lower(username)=lower($1) LIMIT 1`, [username]
    );
    const user = result.rows[0];
    if (!user || user.active !== true || !user.password_hash || !(await argon2.verify(user.password_hash, password))) {
      return res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
    }
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + sessionDays * 24 * 60 * 60 * 1000);
    await pool.query(
      `INSERT INTO public.user_sessions(id,user_id,token_hash,expires_at,user_agent)
       VALUES($1,$2,$3,$4,$5)`,
      [randomUUID(), user.id, tokenHash, expiresAt, String(req.get('user-agent') ?? '').slice(0, 500) || null]
    );
    setSessionCookie(res, token);
    res.json({ authenticated: true });
  } catch (error) { next(error); }
});

app.get('/api/me', authenticate, (req, res) => {
  const u = req.auth;
  res.json({ id: u.user_id, username: u.username, full_name: u.full_name, role: u.role, level: u.level, company_id: u.company_id, department: u.department });
});


// Every business-data request runs under the restricted role and receives
// transaction-local identity context. Never query business tables as owner.
async function withUserTransaction(auth, work) {
  return withTransaction(async client => {
    await client.query('SET LOCAL ROLE elogbook_app');
    await client.query(
      `SELECT set_config('app.user_id',$1,true), set_config('app.company_id',$2,true),
              set_config('app.department',$3,true), set_config('app.level',$4,true),
              set_config('app.role',$5,true)`,
      [auth.user_id, auth.company_id ?? '', auth.department ?? '', auth.level ?? '', auth.role ?? '']
    );
    return work(client);
  });
}
function publicEquipment(row) {
  return { ...(row.equipment_data ?? {}), id: row.id, company_id: row.company_id,
    structure_id: row.structure_id, department: row.department, code: row.code,
    name: row.name, equipment_type: row.equipment_type, location: row.location,
    manufacturer: row.manufacturer, serial: row.serial, status: row.status,
    clean_last_major_at: row.clean_last_major_at, clean_valid_until: row.clean_valid_until,
    created_at: row.created_at, updated_at: row.updated_at };
}
function publicOperation(row) {
  return { ...(row.operation_data ?? {}), id: row.id, company_id: row.company_id,
    structure_id: row.structure_id, department: row.department, equipment_id: row.equipment_id,
    operation_code: row.operation_code, declaration_at: row.declaration_at,
    system_entered_at: row.system_entered_at, operation_start_at: row.operation_start_at,
    operation_end_at: row.operation_end_at, operation_duration_minutes: row.operation_duration_minutes,
    type: row.type, cleaning_subtype: row.cleaning_subtype, description: row.description,
    product: row.product, batch: row.batch, previous_product: row.previous_product,
    previous_batch: row.previous_batch, previous_operation_id: row.previous_operation_id,
    previous_product_override: row.previous_product_override,
    previous_product_override_reason: row.previous_product_override_reason,
    realizer_name: row.realizer_name, created_by_id: row.created_by_id,
    created_by_name: row.created_by_name, declared_by_id: row.declared_by_id,
    declared_by_name: row.declared_by_name, measured_value: row.measured_value,
    observation: row.observation, final_status: row.final_status, late_entry: row.late_entry,
    late_justification: row.late_justification, status: row.status,
    workflow_stage: row.workflow_stage, verification_exempt: row.verification_exempt,
    cancelled_at: row.cancelled_at, cancelled_by_id: row.cancelled_by_id,
    cancelled_by: row.cancelled_by, cancellation_reason: row.cancellation_reason,
    cancellation_detail: row.cancellation_detail, rejected_stage: row.rejected_stage,
    rejected_at: row.rejected_at, rejected_by: row.rejected_by,
    rejected_by_id: row.rejected_by_id, rejection_reason: row.rejection_reason,
    corrected_at: row.corrected_at, corrected_by: row.corrected_by,
    created_at: row.created_at, updated_at: row.updated_at };
}
function writeAudit(client, auth, { action, table, id, summary, oldValue = null, newValue = null, reason = null, department = null, operationCode = null }) {
  return client.query(
    `INSERT INTO public.audit_events
      (id,occurred_at,timestamp,actor_id,actor_name,action,action_type,table_name,record_id,
       company_id,department,operation_id,summary,old_value,new_value,reason,event_data)
     VALUES($1,now(),now(),$2,$3,$4,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13,$14::jsonb)`,
    [randomUUID(), auth.user_id, auth.full_name, action, table, id, auth.company_id,
     department ?? auth.department, table === 'operations' ? id : null, summary, oldValue ? JSON.stringify(oldValue) : null,
     newValue ? JSON.stringify(newValue) : null, reason, JSON.stringify({ source: 'api', actor_role: auth.role })]
  );
}

app.get('/api/data', authenticate, async (req, res, next) => {
  try {
    const data = await withUserTransaction(req.auth, async client => {
      const [equipment, operations, users, companies, auditEvents] = await Promise.all([
        client.query('SELECT * FROM public.equipment ORDER BY code'),
        client.query('SELECT * FROM public.operations ORDER BY system_entered_at DESC'),
        client.query(`SELECT id,username,full_name,role,level,company_id,structure_id,department,active,signature_label FROM public.users ORDER BY full_name`),
        client.query('SELECT id,name,active FROM public.companies ORDER BY name'),
        client.query('SELECT * FROM public.audit_events ORDER BY occurred_at DESC LIMIT 500')
      ]);
      return { equipment: equipment.rows.map(publicEquipment), entries: operations.rows.map(publicOperation),
        users: users.rows, companies: companies.rows, audit_events: auditEvents.rows };
    });
    res.json(data);
  } catch (error) { next(error); }
});

app.post('/api/equipment', authenticate, async (req, res, next) => {
  try {
    const d = req.body ?? {}; const auth = req.auth;
    if (!(auth.level === 'admin' || auth.level === 'verifier' || auth.level === 'moderator')) return res.status(403).json({ error: 'Droit de gestion des équipements insuffisant.' });
    const id = randomUUID();
    const row = await withUserTransaction(auth, async client => {
      const companyId = auth.level === 'admin' ? String(d.company_id ?? auth.company_id) : auth.company_id;
      const department = auth.level === 'admin' ? String(d.department ?? '') : auth.department;
      if (!companyId || !department || !String(d.code ?? '').trim() || !String(d.name ?? '').trim()) {
        const e = new Error('Entreprise, structure, codification et nom sont obligatoires.'); e.status = 400; throw e;
      }
      const result = await client.query(
        `INSERT INTO public.equipment(id,company_id,structure_id,department,code,name,equipment_type,location,manufacturer,serial,status,equipment_data)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb) RETURNING *`,
        [id, companyId, d.structure_id ?? null, department, String(d.code).trim(), String(d.name).trim(),
         d.equipment_type === 'measurement' ? 'measurement' : 'process', d.location || null, d.manufacturer || null,
         d.serial || null, d.status || 'Disponible', JSON.stringify(d)]
      );
      await writeAudit(client, auth, { action: 'INSERT', table: 'equipment', id,
        summary: `Ajout équipement ${d.code} (${department})`, newValue: d, department });
      return publicEquipment(result.rows[0]);
    });
    res.status(201).json(row);
  } catch (error) { next(error); }
});

app.put('/api/equipment/:id', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth, d = req.body ?? {};
    const row = await withUserTransaction(auth, async client => {
      const before = await client.query('SELECT * FROM public.equipment WHERE id=$1 FOR UPDATE', [req.params.id]);
      if (!before.rowCount) { const e = new Error('Équipement introuvable.'); e.status = 404; throw e; }
      const old = publicEquipment(before.rows[0]);
      const result = await client.query(
        `UPDATE public.equipment SET code=$2,name=$3,equipment_type=$4,location=$5,manufacturer=$6,serial=$7,status=$8,
          equipment_data=$9::jsonb,updated_at=now() WHERE id=$1 RETURNING *`,
        [req.params.id, d.code ?? old.code, d.name ?? old.name, d.equipment_type ?? old.equipment_type,
         d.location ?? old.location, d.manufacturer ?? old.manufacturer, d.serial ?? old.serial,
         d.status ?? old.status, JSON.stringify({ ...old, ...d })]
      );
      await writeAudit(client, auth, { action: 'UPDATE', table: 'equipment', id: req.params.id,
        summary: `Modification équipement ${old.code}`, oldValue: old, newValue: d, department: old.department });
      return publicEquipment(result.rows[0]);
    });
    res.json(row);
  } catch (error) { next(error); }
});

app.post('/api/operations', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth, d = req.body ?? {};
    const row = await withUserTransaction(auth, async client => {
      const eqResult = await client.query('SELECT * FROM public.equipment WHERE id=$1', [d.equipment_id]);
      if (!eqResult.rowCount) { const e = new Error('Équipement introuvable ou hors périmètre.'); e.status = 404; throw e; }
      const eq = publicEquipment(eqResult.rows[0]);
      if (auth.level === 'qa' && eq.equipment_type !== 'measurement') { const e = new Error('L’AQ ne peut déclarer que des opérations sur les équipements de mesure.'); e.status = 403; throw e; }
      if (['Hors service','En maintenance','En attente de qualification'].includes(eq.status) && String(d.type ?? '').toLowerCase().includes('utilisation')) {
        const e = new Error('Utilisation bloquée : statut équipement incompatible.'); e.status = 409; throw e;
      }
      const start = new Date(d.operation_start_at ?? d.performed_at);
      if (!d.type || Number.isNaN(+start) || start > new Date()) { const e = new Error('Type et date/heure de début valides obligatoires.'); e.status = 400; throw e; }
      if (d.late_entry && !String(d.late_justification ?? '').trim()) { const e = new Error('La justification de saisie tardive est obligatoire.'); e.status = 400; throw e; }
      if (d.type === 'Nettoyage équipement' && !['major','minor'].includes(d.cleaning_subtype)) { const e = new Error('La nature du nettoyage doit être sélectionnée.'); e.status = 400; throw e; }
      const id = randomUUID(), entered = new Date(), companyId = eq.company_id;
      const codeResult = await client.query('SELECT public.next_operation_code($1,$2) AS code', [companyId, entered.toISOString()]);
      const code = codeResult.rows[0].code;
      const end = d.operation_end_at ? new Date(d.operation_end_at) : null;
      if (end && (Number.isNaN(+end) || end < start || end > new Date())) { const e = new Error('Date/heure de fin invalide.'); e.status = 400; throw e; }
      const exempt = auth.level === 'qa' && eq.equipment_type === 'measurement';
      const payload = { ...d, id, operation_code: code, company_id: companyId, department: eq.department,
        equipment_code: eq.code, equipment_name: eq.name, equipment_type: eq.equipment_type,
        realizer_name: auth.full_name, created_by_id: auth.user_id, created_by_name: auth.full_name,
        declared_by_id: auth.user_id, declared_by_name: auth.full_name, performed_at: start.toISOString(),
        operation_start_at: start.toISOString(), operation_end_at: end?.toISOString() ?? null,
        declaration_at: d.declaration_at ?? entered.toISOString(), system_entered_at: entered.toISOString(),
        created_at: entered.toISOString(), late_entry: !!d.late_entry, verification_exempt: exempt,
        status: exempt ? 'Réalisation signée – vérification non requise' : 'Brouillon',
        workflow_stage: exempt ? 'completed' : 'realization', equipment_status_before: eq.status,
        ...(exempt ? { realization_signed_at: entered.toISOString(), realization_signed_by_id: auth.user_id,
          realization_signed_by: auth.full_name,
          realization_comment: 'Opération réalisée par l’Assurance qualité sur un équipement de mesure – vérification non requise selon la règle V7.8.' } : {}) };
      const result = await client.query(
        `INSERT INTO public.operations(id,company_id,structure_id,department,equipment_id,operation_code,declaration_at,system_entered_at,
          operation_start_at,operation_end_at,operation_duration_minutes,type,cleaning_subtype,description,product,batch,
          previous_product,previous_batch,previous_operation_id,previous_product_override,previous_product_override_reason,
          realizer_name,created_by_id,created_by_name,declared_by_id,declared_by_name,measured_value,observation,final_status,
          equipment_status_before,late_entry,late_justification,status,workflow_stage,verification_exempt,operation_data)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36::jsonb)
         RETURNING *`,
        [id, companyId, eq.structure_id, eq.department, eq.id, code, payload.declaration_at, entered.toISOString(), start.toISOString(),
         end?.toISOString() ?? null, d.operation_duration_minutes ?? null, d.type, d.cleaning_subtype ?? null, d.description ?? null,
         d.product ?? null, d.batch ?? null, d.previous_product ?? null, d.previous_batch ?? null, d.previous_operation_id ?? null,
         !!d.previous_product_override, d.previous_product_override_reason ?? null, auth.full_name, auth.user_id, auth.full_name,
         auth.user_id, auth.full_name, d.measured_value ?? null, d.observation ?? null, d.final_status ?? null, eq.status,
         !!d.late_entry, d.late_justification ?? null, payload.status, payload.workflow_stage, exempt, JSON.stringify(payload)]
      );
      if (exempt) {
        await client.query(
          `INSERT INTO public.operation_signatures(id,company_id,operation_id,signature_stage,signer_user_id,signer_name,signer_role,signed_at,comment,signature_meaning)
           VALUES($1,$2,$3,'realization',$4,$5,$6,$7,$8,'Attestation de réalisation AQ – vérification non requise')`,
          [randomUUID(), companyId, id, auth.user_id, auth.full_name, auth.role, entered.toISOString(), payload.realization_comment]
        );
      }
      await writeAudit(client, auth, { action: 'INSERT', table: 'operations', id,
        summary: `Déclaration ${d.type} – ${eq.department}`, newValue: payload, department: eq.department, operationCode: code });
      return publicOperation(result.rows[0]);
    });
    res.status(201).json(row);
  } catch (error) { next(error); }
});


function isQaUser(auth) { return auth.level === 'qa' || auth.role === 'quality_assurance'; }
function isVerifierUser(auth) { return auth.level === 'verifier' || auth.level === 'moderator'; }
function isAdminUser(auth) { return auth.role === 'admin' || auth.level === 'admin'; }
function canReviewDepartment(auth, op) {
  return auth.company_id === op.company_id && (isQaUser(auth) || (isVerifierUser(auth) && auth.department === op.department));
}
async function loadOperationForUpdate(client, id) {
  const r = await client.query('SELECT * FROM public.operations WHERE id=$1 FOR UPDATE', [id]);
  if (!r.rowCount) { const e = new Error('Opération introuvable ou hors périmètre.'); e.status = 404; throw e; }
  return r.rows[0];
}
async function saveOperationData(client, row, patch, sqlPatch = {}) {
  const merged = { ...(row.operation_data ?? {}), ...patch };
  const cols = ['operation_data=$2::jsonb','updated_at=now()'];
  const vals = [row.id, JSON.stringify(merged)];
  for (const [column, value] of Object.entries(sqlPatch)) { vals.push(value); cols.push(`${column}=$${vals.length}`); }
  const r = await client.query(`UPDATE public.operations SET ${cols.join(',')} WHERE id=$1 RETURNING *`, vals);
  return r.rows[0];
}

// Electronic signature workflow: realization -> structure review -> QA review.
app.post('/api/operations/:id/sign', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth, stage = String(req.body?.stage ?? ''), comment = String(req.body?.comment ?? '').trim();
    if (!['realization','structure_verification','qa_verification'].includes(stage)) return res.status(400).json({ error: 'Étape de signature invalide.' });
    const updated = await withUserTransaction(auth, async client => {
      const op = await loadOperationForUpdate(client, req.params.id);
      if (op.status === 'Annulé') { const e = new Error('Une opération annulée ne peut plus être signée.'); e.status = 409; throw e; }
      const data = op.operation_data ?? {};
      const now = new Date().toISOString();
      let patch = {}, sqlPatch = {}, signatureRole = auth.role;
      if (stage === 'realization') {
        if (op.created_by_id !== auth.user_id) { const e = new Error('Seul le déclarant peut signer la réalisation.'); e.status = 403; throw e; }
        if (data.realization_signed_at || op.workflow_stage !== 'realization') { const e = new Error('La réalisation a déjà été signée ou cette étape est fermée.'); e.status = 409; throw e; }
        patch = { realization_signed_at: now, realization_signed_by_id: auth.user_id, realization_signed_by: auth.full_name, realization_comment: comment, status: 'En attente de vérification structure', workflow_stage: 'structure_review' };
        sqlPatch = { status: patch.status, workflow_stage: patch.workflow_stage };
      } else if (stage === 'structure_verification') {
        if (auth.level !== 'verifier' || !canReviewDepartment(auth, op) || isAdminUser(auth)) { const e = new Error('Droit de vérification de structure insuffisant.'); e.status = 403; throw e; }
        if (op.verification_exempt || !data.realization_signed_at || data.verified_at || op.workflow_stage !== 'structure_review') { const e = new Error('L’opération n’est pas éligible à cette vérification.'); e.status = 409; throw e; }
        if (data.realization_signed_by_id === auth.user_id) { const e = new Error('Séparation des tâches : le réalisateur ne peut pas vérifier sa propre opération.'); e.status = 403; throw e; }
        patch = { verified_at: now, verified_by_id: auth.user_id, verified_by: auth.full_name, verification_comment: comment, status: 'En attente de vérification AQ', workflow_stage: 'qa_review' };
        sqlPatch = { status: patch.status, workflow_stage: patch.workflow_stage };
      } else {
        if (!isQaUser(auth) || !canReviewDepartment(auth, op)) { const e = new Error('Cette étape est réservée à l’Assurance qualité de l’entreprise.'); e.status = 403; throw e; }
        if (op.verification_exempt || !data.verified_at || data.verified_by_qa_at || op.workflow_stage !== 'qa_review') { const e = new Error('La vérification de structure doit être terminée avant la vérification AQ.'); e.status = 409; throw e; }
        if ([data.realization_signed_by_id, data.verified_by_id].includes(auth.user_id)) { const e = new Error('Séparation des tâches : l’AQ ne peut pas valider une opération qu’elle a réalisée ou vérifiée.'); e.status = 403; throw e; }
        patch = { verified_by_qa_at: now, verified_by_qa_id: auth.user_id, verified_by_qa: auth.full_name, qa_verification_comment: comment, status: 'Opération vérifiée AQ', workflow_stage: 'completed' };
        sqlPatch = { status: patch.status, workflow_stage: patch.workflow_stage };
      }
      await client.query(
        `INSERT INTO public.operation_signatures(id,company_id,operation_id,signature_stage,signer_user_id,signer_name,signer_role,signed_at,comment,signature_meaning)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (operation_id,signature_stage) DO NOTHING`,
        [randomUUID(), op.company_id, op.id, stage, auth.user_id, auth.full_name, signatureRole, now, comment || null,
         stage === 'realization' ? 'Attestation de réalisation' : stage === 'structure_verification' ? 'Vérification de structure' : 'Vérification finale Assurance qualité']
      );
      const saved = await saveOperationData(client, op, patch, sqlPatch);
      if (stage === 'qa_verification' && op.type === 'Nettoyage équipement' && op.cleaning_subtype === 'major') {
        await client.query(`UPDATE public.equipment SET status='Propre',clean_last_major_at=COALESCE($2,$3),clean_valid_until=$4,updated_at=now() WHERE id=$1`,
          [op.equipment_id, data.clean_last_major_at ?? null, op.operation_end_at, data.clean_valid_until ?? null]);
      }
      await writeAudit(client, auth, { action: `SIGNATURE_${stage.toUpperCase()}`, table: 'operations', id: op.id,
        summary: `Signature ${stage} par ${auth.full_name}`, oldValue: { status: op.status }, newValue: { ...patch, signature_stage: stage }, department: op.department });
      return publicOperation(saved);
    });
    res.json(updated);
  } catch (error) { next(error); }
});

app.post('/api/operations/:id/reject', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth, reason = String(req.body?.reason ?? '').trim();
    if (!reason) return res.status(400).json({ error: 'Le motif du retour est obligatoire.' });
    const result = await withUserTransaction(auth, async client => {
      const op = await loadOperationForUpdate(client, req.params.id);
      if (!canReviewDepartment(auth, op) || (!isQaUser(auth) && !isVerifierUser(auth)) || isAdminUser(auth)) { const e = new Error('Droit de retour pour correction insuffisant.'); e.status = 403; throw e; }
      const data = op.operation_data ?? {};
      const eligible = (op.workflow_stage === 'structure_review' && isVerifierUser(auth) && !isQaUser(auth)) || (op.workflow_stage === 'qa_review' && isQaUser(auth));
      if (!eligible || op.status === 'Annulé' || op.workflow_stage === 'completed') { const e = new Error('Cette opération ne peut pas être retournée à cette étape.'); e.status = 409; throw e; }
      const now = new Date().toISOString();
      const patch = { rejected_stage: op.status, rejected_at: now, rejected_by: auth.full_name, rejected_by_id: auth.user_id,
        rejection_reason: reason, status: 'Retourné pour correction', workflow_stage: 'correction' };
      const saved = await saveOperationData(client, op, patch, { status: patch.status, workflow_stage: patch.workflow_stage,
        rejected_stage: patch.rejected_stage, rejected_at: now, rejected_by: auth.full_name, rejected_by_id: auth.user_id, rejection_reason: reason });
      await writeAudit(client, auth, { action: 'REJECT_RETURN_CORRECTION', table: 'operations', id: op.id,
        summary: `Retour pour correction par ${auth.full_name}`, oldValue: { status: op.status }, newValue: patch, reason, department: op.department });
      return publicOperation(saved);
    });
    res.json(result);
  } catch (error) { next(error); }
});

app.post('/api/operations/:id/correct', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth, d = req.body ?? {}, reason = String(d.reason ?? '').trim();
    if (!reason) return res.status(400).json({ error: 'La justification de correction est obligatoire.' });
    const result = await withUserTransaction(auth, async client => {
      const op = await loadOperationForUpdate(client, req.params.id);
      const data = op.operation_data ?? {};
      const permitted = op.created_by_id === auth.user_id || (isVerifierUser(auth) && !isAdminUser(auth) && auth.company_id === op.company_id && auth.department === op.department);
      if (!permitted || op.status !== 'Retourné pour correction' || op.workflow_stage !== 'correction') { const e = new Error('Droit de correction insuffisant ou opération non retournée.'); e.status = 403; throw e; }
      const performed = d.operation_start_at ?? d.performed_at;
      if (!d.description?.trim() || !performed || Number.isNaN(Date.parse(performed)) || Date.parse(performed) > Date.now()) { const e = new Error('Description et date/heure de réalisation corrigées valides obligatoires.'); e.status = 400; throw e; }
      const fields = ['description','product','batch','measured_value','observation','operation_start_at','operation_end_at'];
      const oldValue = Object.fromEntries(fields.map(k => [k, k === 'operation_start_at' ? op.operation_start_at : (op[k] ?? data[k] ?? null)]));
      const newValue = { description: d.description.trim(), product: d.product ?? op.product, batch: d.batch ?? op.batch,
        measured_value: d.measured_value ?? op.measured_value, observation: d.observation ?? op.observation,
        operation_start_at: new Date(performed).toISOString(), operation_end_at: d.operation_end_at ?? op.operation_end_at };
      if (newValue.operation_end_at && (Date.parse(newValue.operation_end_at) < Date.parse(newValue.operation_start_at) || Date.parse(newValue.operation_end_at) > Date.now())) { const e = new Error('Date/heure de fin corrigée invalide.'); e.status = 400; throw e; }
      const correctionId = randomUUID(), now = new Date().toISOString();
      await client.query(`INSERT INTO public.operation_corrections(id,company_id,operation_id,corrected_by_user_id,corrected_by_name,corrected_at,reason,old_value,new_value,workflow_restarted)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,true)`,
        [correctionId, op.company_id, op.id, auth.user_id, auth.full_name, now, reason, JSON.stringify(oldValue), JSON.stringify(newValue)]);
      const history = Array.isArray(data.correction_history) ? data.correction_history : [];
      history.push({ at: now, by: auth.full_name, by_id: auth.user_id, reason, old_value: oldValue, new_value: newValue });
      const patch = { ...newValue, performed_at: newValue.operation_start_at, correction_history: history,
        corrected_at: now, corrected_by: auth.full_name, realization_signed_at: null, realization_signed_by_id: null, realization_signed_by: null,
        realization_comment: null, verified_at: null, verified_by_id: null, verified_by: null, verification_comment: null,
        verified_by_qa_at: null, verified_by_qa_id: null, verified_by_qa: null, qa_verification_comment: null,
        rejected_at: null, rejected_by: null, rejected_by_id: null, rejection_reason: null,
        status: 'Brouillon', workflow_stage: 'realization' };
      const saved = await saveOperationData(client, op, patch, { description: newValue.description, product: newValue.product,
        batch: newValue.batch, measured_value: newValue.measured_value, observation: newValue.observation,
        operation_start_at: newValue.operation_start_at, operation_end_at: newValue.operation_end_at,
        status: 'Brouillon', workflow_stage: 'realization', corrected_at: now, corrected_by: auth.full_name,
        rejected_at: null, rejected_by: null, rejected_by_id: null, rejection_reason: null });
      await writeAudit(client, auth, { action: 'OPERATION_CORRECTED', table: 'operations', id: op.id,
        summary: `Correction versionnée par ${auth.full_name}`, oldValue, newValue, reason, department: op.department });
      return publicOperation(saved);
    });
    res.json(result);
  } catch (error) { next(error); }
});

app.post('/api/operations/:id/cancel', authenticate, async (req, res, next) => {
  try {
    const auth = req.auth, reason = String(req.body?.reason ?? '').trim(), detail = String(req.body?.detail ?? '').trim();
    if (!isQaUser(auth) || !reason) return res.status(403).json({ error: 'Seule l’Assurance qualité peut annuler une opération avec un motif.' });
    const result = await withUserTransaction(auth, async client => {
      const op = await loadOperationForUpdate(client, req.params.id);
      if (op.status === 'Annulé') { const e = new Error('Opération déjà annulée.'); e.status = 409; throw e; }
      const data = op.operation_data ?? {}, now = new Date().toISOString();
      const patch = { status: 'Annulé', cancelled_at: now, cancelled_by_id: auth.user_id, cancelled_by: auth.full_name,
        cancellation_reason: reason, cancellation_detail: detail };
      const saved = await saveOperationData(client, op, patch, { status: 'Annulé', cancelled_at: now,
        cancelled_by_id: auth.user_id, cancelled_by: auth.full_name, cancellation_reason: reason, cancellation_detail: detail });
      if (op.type === 'Nettoyage équipement' && op.cleaning_subtype === 'major' && data.clean_last_major_at) {
        await client.query(`UPDATE public.equipment SET status=$2,clean_last_major_at=NULL,clean_valid_until=NULL,updated_at=now() WHERE id=$1`,
          [op.equipment_id, data.equipment_status_before ?? 'Disponible']);
      } else if (op.final_status && data.equipment_status_before) {
        await client.query(`UPDATE public.equipment SET status=$2,updated_at=now() WHERE id=$1 AND status=$3`,
          [op.equipment_id, data.equipment_status_before, op.final_status]);
      }
      await writeAudit(client, auth, { action: 'OPERATION_CANCELLED', table: 'operations', id: op.id,
        summary: `Annulation par Assurance qualité : ${reason}`, oldValue: { status: op.status }, newValue: patch, reason, department: op.department });
      return publicOperation(saved);
    });
    res.json(result);
  } catch (error) { next(error); }
});

app.post('/api/logout', authenticate, async (req, res, next) => {
  try {
    const tokenHash = hashToken(req.cookies[cookieName]);
    await pool.query('UPDATE public.user_sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL', [tokenHash]);
    clearSessionCookie(res);
    res.json({ authenticated: false });
  } catch (error) { next(error); }
});

app.use((err, _req, res, _next) => {
  // Do not return SQL details, credentials, hashes, or stack traces to clients.
  console.error('E-Logbook API error:', err?.message ?? 'unknown');
  const status = Number.isInteger(err?.status) ? err.status : 500;
  res.status(status).json({ error: status === 500 ? 'Erreur interne du serveur.' : err.message });
});

export default app;

if (process.env.NODE_ENV !== 'production' && process.env.RUN_LOCAL === '1') {
  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => console.log(`E-Logbook API listening on ${port}`));
}
