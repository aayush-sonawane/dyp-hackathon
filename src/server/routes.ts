import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import express from 'express';
import type { Request, Response } from 'express';
import { buildMerkleTreeVisualization } from '../crypto/merkle.ts';
import { LEGAL_BOUNDARY_DISCLAIMER, OFFLINE_CONSISTENCY_NOTICE } from '../crypto/types.ts';
import type { UserRole } from '../crypto/types.ts';
import { seedDemoDatabase } from './seed.ts';
import {
  buildOfflineBundleForRecord,
  clearAuditSimulations,
  commitRecord,
  getAllCheckpoints,
  getAuditStatus,
  getCheckpointById,
  getConsistencyBetweenCheckpoints,
  getLatestCheckpoint,
  getLineage,
  getPublicLeafRows,
  revokeSigningKey,
  rotateDepartmentKey,
  runAuditSimulation,
  runLiveAuditCheck,
  toPublicLeafObject,
  verifyRecordOnline,
  witnessVerifyAndCosign,
} from './service.ts';
import type { AuthActor } from './service.ts';

interface AuthedRequest extends Request {
  actor?: AuthActor;
}

export function createApiRouter(db: DatabaseSync) {
  const router = express.Router();
  const sessions = new Map<string, AuthActor>();

  function getActorFromReq(req: Request): AuthActor | null {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    return sessions.get(token) ?? null;
  }

  function requireAuth(roles?: UserRole[]) {
    return (req: AuthedRequest, res: Response, next: () => void) => {
      const actor = getActorFromReq(req);
      if (!actor) {
        res.status(401).json({
          error: 'Authentication required. Please select a demo account to perform this action.',
        });
        return;
      }
      if (roles && !roles.includes(actor.role)) {
        res.status(403).json({
          error: `Role ${actor.role} is not authorized for this action. Required: ${roles.join(' or ')}.`,
        });
        return;
      }
      req.actor = actor;
      next();
    };
  }

  // Health
  router.get('/health', (_req, res) => {
    const cp = getLatestCheckpoint(db);
    res.json({
      status: 'ok',
      service: 'govct-api',
      timestamp: new Date().toISOString(),
      tree_size: cp?.tree_size ?? 0,
      latest_checkpoint_id: cp?.checkpoint_id ?? null,
    });
  });

  // Demo accounts & Auth
  router.get('/auth/demo-accounts', (_req, res) => {
    const users = db
      .prepare('SELECT user_id, username, display_name, role, dept_id, witness_id, email, title FROM users ORDER BY rowid ASC')
      .all();
    res.json({
      demo_notice:
        'Demo accounts are provided strictly for prototype walkthrough and role-switching. They do not represent production identity verification.',
      accounts: users,
    });
  });

  router.post('/auth/login', (req, res) => {
    const { user_id, username } = req.body || {};
    const user = (user_id
      ? db.prepare('SELECT * FROM users WHERE user_id = ?').get(String(user_id))
      : db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || ''))) as
      | (AuthActor & { email: string; title: string })
      | undefined;

    if (!user) {
      res.status(404).json({ error: 'Demo account not found.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    const actor: AuthActor = {
      user_id: user.user_id,
      username: user.username,
      display_name: user.display_name,
      role: user.role,
      dept_id: user.dept_id,
      witness_id: user.witness_id,
    };
    sessions.set(token, actor);
    res.json({
      token,
      user,
      demo_notice: 'Authenticated in prototype Demo Mode.',
    });
  });

  router.get('/auth/me', (req, res) => {
    const actor = getActorFromReq(req);
    if (!actor) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json({ user: actor });
  });

  // Overview Dashboard
  router.get('/overview', (_req, res) => {
    const leaves = getPublicLeafRows(db);
    const recordsCount = (db.prepare('SELECT COUNT(*) as cnt FROM records').get() as { cnt: number }).cnt;
    const revokedCount = (db.prepare("SELECT COUNT(*) as cnt FROM records WHERE current_status = 'REVOKED'").get() as { cnt: number }).cnt;
    const correctedCount = (db.prepare("SELECT COUNT(*) as cnt FROM records WHERE current_status = 'CORRECTED'").get() as { cnt: number }).cnt;
    const deptCount = (db.prepare('SELECT COUNT(*) as cnt FROM departments').get() as { cnt: number }).cnt;
    const activeWitnesses = (db.prepare("SELECT COUNT(*) as cnt FROM witnesses WHERE status = 'ACTIVE'").get() as { cnt: number }).cnt;
    const verifications = db.prepare('SELECT * FROM verification_sessions').all() as Array<{
      mode: string;
      outcome: string;
      verified_at: string;
    }>;
    const verifiedTotal = verifications.filter((v) => v.outcome === 'VERIFIED').length;
    const failedTotal = verifications.filter(
      (v) => !['VERIFIED', 'SUPERSEDED', 'REVOKED'].includes(v.outcome),
    ).length;
    const offlineTotal = verifications.filter((v) => v.mode === 'OFFLINE').length;

    const latestCheckpoint = getLatestCheckpoint(db);
    const audit = getAuditStatus(db);
    const activity = db
      .prepare('SELECT * FROM activity_logs ORDER BY created_at DESC, id DESC LIMIT 12')
      .all();

    // Daily commitments series
    const dayMap = new Map<string, number>();
    for (const l of leaves) {
      const day = l.committed_at.slice(0, 10);
      dayMap.set(day, (dayMap.get(day) ?? 0) + 1);
    }
    const dailySeries = Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, commitments: count }));

    // Dept distribution
    const deptCounts = db
      .prepare(
        `SELECT d.dept_id, d.short_name as name, COUNT(l.leaf_index) as commitments
         FROM departments d
         LEFT JOIN public_log_leaves l ON l.dept_id = d.dept_id
         GROUP BY d.dept_id
         ORDER BY commitments DESC`,
      )
      .all();

    // Category distribution
    const categoryCounts = db
      .prepare(
        `SELECT record_category as category, COUNT(*) as count
         FROM public_log_leaves
         GROUP BY record_category`,
      )
      .all();

    res.json({
      kpis: {
        total_records_committed: leaves.length,
        unique_records: recordsCount,
        departments_connected: deptCount,
        merkle_tree_size: latestCheckpoint?.tree_size ?? leaves.length,
        latest_checkpoint_id: latestCheckpoint?.checkpoint_id ?? 0,
        latest_checkpoint_status: latestCheckpoint?.status ?? 'NONE',
        verified_records: verifiedTotal,
        active_witnesses: activeWitnesses,
        audit_alerts: audit.events.filter((e) => e.severity !== 'INFO').length,
        revoked_records: revokedCount,
        corrected_records: correctedCount,
      },
      global_integrity: {
        status: audit.status,
        checkpoint_id: latestCheckpoint?.checkpoint_id ?? 0,
        tree_size: latestCheckpoint?.tree_size ?? 0,
        root_hash: latestCheckpoint?.root_hash ?? '',
        last_audit_at: audit.last_audit_at,
        live_log_verified: audit.live_log_verified,
      },
      charts: {
        daily_commitments: dailySeries,
        department_distribution: deptCounts,
        category_distribution: categoryCounts,
        verification_activity: {
          successful: verifiedTotal,
          failed: failedTotal,
          offline: offlineTotal,
          revoked_or_superseded: verifications.filter(
            (v) => v.outcome === 'REVOKED' || v.outcome === 'SUPERSEDED',
          ).length,
          total: verifications.length,
        },
      },
      recent_activity: activity,
      legal_disclaimer: LEGAL_BOUNDARY_DISCLAIMER,
    });
  });

  // Departments
  router.get('/departments', (_req, res) => {
    const depts = db.prepare('SELECT * FROM departments ORDER BY dept_id ASC').all() as Array<{
      dept_id: string;
      name: string;
      short_name: string;
      jurisdiction: string;
      description: string;
      contact_email: string;
    }>;

    const enriched = depts.map((d) => {
      const leafCount = (db
        .prepare('SELECT COUNT(*) as cnt FROM public_log_leaves WHERE dept_id = ?')
        .get(d.dept_id) as { cnt: number }).cnt;
      const recordCount = (db
        .prepare('SELECT COUNT(*) as cnt FROM records WHERE dept_id = ?')
        .get(d.dept_id) as { cnt: number }).cnt;
      const activeKey = db
        .prepare("SELECT kid, status, signed_count FROM issuer_keys WHERE dept_id = ? AND status = 'ACTIVE' LIMIT 1")
        .get(d.dept_id);
      const revokedCount = (db
        .prepare("SELECT COUNT(*) as cnt FROM records WHERE dept_id = ? AND current_status = 'REVOKED'")
        .get(d.dept_id) as { cnt: number }).cnt;
      return {
        ...d,
        total_commitments: leafCount,
        unique_records: recordCount,
        revoked_records: revokedCount,
        active_key: activeKey || null,
      };
    });

    res.json({ departments: enriched });
  });

  router.get('/departments/:deptId', (req, res) => {
    const dept = db
      .prepare('SELECT * FROM departments WHERE dept_id = ?')
      .get(req.params.deptId);
    if (!dept) {
      res.status(404).json({ error: 'Department not found.' });
      return;
    }
    const leaves = db
      .prepare(
        `SELECT l.*, r.current_version, r.current_status
         FROM public_log_leaves l
         JOIN records r ON r.record_id = l.record_id
         WHERE l.dept_id = ?
         ORDER BY l.leaf_index DESC`,
      )
      .all(req.params.deptId);
    const keys = db
      .prepare(
        'SELECT kid, dept_id, public_key_hex, status, created_at, last_used_at, signed_count, revoked_reason FROM issuer_keys WHERE dept_id = ? ORDER BY created_at DESC',
      )
      .all(req.params.deptId);
    const verifs = db
      .prepare(
        `SELECT vs.* FROM verification_sessions vs
         JOIN records r ON r.record_id = vs.record_id
         WHERE r.dept_id = ?
         ORDER BY vs.verified_at DESC LIMIT 20`,
      )
      .all(req.params.deptId);

    res.json({
      department: dept,
      leaves: (leaves as Array<Record<string, unknown>>).map((l) => ({
        ...l,
        metadata: JSON.parse(String(l.metadata_json)),
      })),
      keys,
      verifications: verifs,
    });
  });

  // POST /v1/records/commit (Core API Contract)
  router.post(
    '/records/commit',
    requireAuth(['SUPER_ADMIN', 'DEPARTMENT_OFFICIAL']),
    (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        if (!body.record_id || !body.dept_id || !body.record_category || !body.entry_kind || !body.payload) {
          res.status(400).json({
            error: 'Missing required fields: record_id, dept_id, record_category, entry_kind, payload.',
          });
          return;
        }
        const result = commitRecord(db, req.actor!, {
          record_id: String(body.record_id),
          dept_id: body.dept_id,
          record_category: body.record_category,
          entry_kind: body.entry_kind,
          payload: body.payload,
          metadata: body.metadata || {},
          reason: body.reason ? String(body.reason) : undefined,
          kid: body.kid ? String(body.kid) : undefined,
        });
        res.status(201).json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Commit failed';
        const status = msg.startsWith('Unauthorized') ? 403 : 400;
        res.status(status).json({ error: msg });
      }
    },
  );

  // Protected private payload lookup (for official correction workflow)
  router.get(
    '/records/:id/private-payload',
    requireAuth(['SUPER_ADMIN', 'DEPARTMENT_OFFICIAL']),
    (req: AuthedRequest, res) => {
      const record = db
        .prepare('SELECT * FROM records WHERE record_id = ?')
        .get(req.params.id) as { record_id: string; dept_id: string } | undefined;
      if (!record) {
        res.status(404).json({ error: 'Record not found.' });
        return;
      }
      if (req.actor!.role === 'DEPARTMENT_OFFICIAL' && req.actor!.dept_id !== record.dept_id) {
        res.status(403).json({ error: 'Forbidden: record belongs to a different department.' });
        return;
      }
      const payloadRow = db
        .prepare(
          'SELECT version_label, canonical_payload_json, kid, created_at FROM record_payloads WHERE record_id = ? ORDER BY payload_id DESC LIMIT 1',
        )
        .get(req.params.id) as
        | { version_label: string; canonical_payload_json: string; kid: string; created_at: string }
        | undefined;
      if (!payloadRow) {
        res.status(404).json({ error: 'Payload not found.' });
        return;
      }
      res.json({
        record,
        version_label: payloadRow.version_label,
        payload: JSON.parse(payloadRow.canonical_payload_json),
        kid: payloadRow.kid,
      });
    },
  );

  // GET /v1/records/:id/lineage (Core API Contract)
  router.get('/records/:id/lineage', (req, res) => {
    const lineage = getLineage(db, req.params.id);
    if (!lineage) {
      res.status(404).json({ error: `Record ${req.params.id} not found.` });
      return;
    }
    res.json(lineage);
  });

  // Online Citizen Verification
  router.get('/records/:id/verify', (req, res) => {
    const leafIndexParam = req.query.leaf_index !== undefined ? Number(req.query.leaf_index) : undefined;
    const mode = req.query.mode === 'QR' ? 'QR' : 'ONLINE';
    const report = verifyRecordOnline(
      db,
      req.params.id,
      Number.isFinite(leafIndexParam) ? leafIndexParam : undefined,
      mode,
    );
    res.json(report);
  });

  // Offline Bundle Export
  router.get('/records/:id/offline-bundle', (req, res) => {
    const leafIndexParam = req.query.leaf_index !== undefined ? Number(req.query.leaf_index) : undefined;
    const bundle = buildOfflineBundleForRecord(
      db,
      req.params.id,
      Number.isFinite(leafIndexParam) ? leafIndexParam : undefined,
    );
    if (!bundle) {
      res.status(404).json({ error: `Record ${req.params.id} not found.` });
      return;
    }
    res.json(bundle);
  });

  // Public Append-Only Log (ZERO PII!)
  router.get('/public-log', (req, res) => {
    let leaves = getPublicLeafRows(db).map((row) => ({
      leaf_index: row.leaf_index,
      dept_id: row.dept_id,
      dept_short_name: row.dept_short_name,
      kid: row.kid,
      record_id: row.record_id,
      record_category: row.record_category,
      version_label: row.version_label,
      entry_kind: row.entry_kind,
      supersedes_record_id: row.supersedes_record_id,
      supersedes_leaf_index: row.supersedes_leaf_index,
      commitment_hash: row.commitment_hash,
      metadata: JSON.parse(row.metadata_json),
      leaf_hash: row.leaf_hash,
      checkpoint_id: row.checkpoint_id,
      committed_at: row.committed_at,
    }));

    const { dept_id, record_category, version_label, entry_kind, checkpoint_id, search } = req.query;
    if (dept_id && dept_id !== 'ALL') leaves = leaves.filter((l) => l.dept_id === dept_id);
    if (record_category && record_category !== 'ALL') {
      leaves = leaves.filter((l) => l.record_category === record_category);
    }
    if (version_label && version_label !== 'ALL') {
      leaves = leaves.filter((l) => l.version_label === version_label);
    }
    if (entry_kind && entry_kind !== 'ALL') {
      leaves = leaves.filter((l) => l.entry_kind === entry_kind);
    }
    if (checkpoint_id && checkpoint_id !== 'ALL') {
      leaves = leaves.filter((l) => l.checkpoint_id === Number(checkpoint_id));
    }
    if (search) {
      const q = String(search).toLowerCase();
      leaves = leaves.filter(
        (l) =>
          l.record_id.toLowerCase().includes(q) ||
          l.commitment_hash.toLowerCase().includes(q) ||
          l.leaf_hash.toLowerCase().includes(q),
      );
    }

    res.json({
      zero_pii_policy: 'Public log leaves contain salted commitments and non-PII metadata only.',
      total: leaves.length,
      leaves,
    });
  });

  // Merkle Tree Visualization Data
  router.get('/merkle/tree', (_req, res) => {
    const leaves = getPublicLeafRows(db);
    const leafHashes = leaves.map((l) => l.leaf_hash);
    const tree = buildMerkleTreeVisualization(leafHashes);
    const latestCheckpoint = getLatestCheckpoint(db);
    res.json({
      tree,
      leaves: leaves.map((l) => ({
        leaf_index: l.leaf_index,
        record_id: l.record_id,
        dept_id: l.dept_id,
        version_label: l.version_label,
        entry_kind: l.entry_kind,
        commitment_hash: l.commitment_hash,
        leaf_hash: l.leaf_hash,
      })),
      latest_checkpoint: latestCheckpoint,
    });
  });

  // Checkpoints
  router.get('/checkpoints', (_req, res) => {
    res.json({ checkpoints: getAllCheckpoints(db) });
  });

  // GET /v1/checkpoints/latest (Core API Contract)
  router.get('/checkpoints/latest', (_req, res) => {
    const cp = getLatestCheckpoint(db);
    if (!cp) {
      res.status(404).json({ error: 'No checkpoints found.' });
      return;
    }
    res.json(cp);
  });

  // GET /v1/consistency?from=m&to=n (Core API Contract)
  router.get('/consistency', (req, res) => {
    const from = Number(req.query.from);
    const to = Number(req.query.to);
    if (!Number.isInteger(from) || !Number.isInteger(to)) {
      res.status(400).json({ error: 'Query parameters "from" and "to" must be integers.' });
      return;
    }
    try {
      const proof = getConsistencyBetweenCheckpoints(db, from, to);
      res.json(proof);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid consistency query.' });
    }
  });

  // Witnesses
  router.get('/witnesses', (_req, res) => {
    const witnesses = db
      .prepare(
        `SELECT witness_id, name, organization, public_key_hex, status, last_signed_checkpoint_id, last_signed_tree_size, last_signed_root_hash, created_at
         FROM witnesses ORDER BY witness_id ASC`,
      )
      .all();
    const history = db
      .prepare(
        `SELECT ws.id, ws.checkpoint_id, ws.witness_id, w.name as witness_name, ws.signature_hex, ws.status, ws.reason, ws.signed_at, c.tree_size, c.root_hash
         FROM witness_signatures ws
         JOIN witnesses w ON w.witness_id = ws.witness_id
         JOIN checkpoints c ON c.checkpoint_id = ws.checkpoint_id
         ORDER BY ws.id DESC LIMIT 50`,
      )
      .all();
    const checkpoints = getAllCheckpoints(db);
    res.json({ witnesses, history, checkpoints });
  });

  router.post(
    '/witnesses/:witnessId/cosign',
    requireAuth(['SUPER_ADMIN', 'WITNESS']),
    (req, res) => {
      try {
        const { checkpoint_id, simulate_corrupted_root, simulate_non_monotonic_size } = req.body || {};
        const cpId = Number(checkpoint_id);
        if (!Number.isInteger(cpId)) {
          res.status(400).json({ error: 'checkpoint_id is required.' });
          return;
        }
        const result = witnessVerifyAndCosign(db, req.params.witnessId, cpId, {
          simulateCorruptedRoot: simulate_corrupted_root ? String(simulate_corrupted_root) : undefined,
          simulateNonMonotonicSize:
            simulate_non_monotonic_size !== undefined ? Number(simulate_non_monotonic_size) : undefined,
        });
        res.json(result);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Witness cosign error' });
      }
    },
  );

  // GET /v1/audit/status (Core API Contract)
  router.get('/audit/status', (_req, res) => {
    res.json(getAuditStatus(db));
  });

  router.post('/audit/run', requireAuth(['SUPER_ADMIN', 'AUDITOR']), (_req, res) => {
    res.json(runLiveAuditCheck(db));
  });

  router.post('/audit/simulate', requireAuth(['SUPER_ADMIN', 'AUDITOR']), (req, res) => {
    const { scenario, target_record_id } = req.body || {};
    if (!['TAMPER', 'DELETION', 'REORDER', 'SPLIT_VIEW'].includes(scenario)) {
      res.status(400).json({ error: 'Scenario must be TAMPER, DELETION, REORDER, or SPLIT_VIEW.' });
      return;
    }
    res.json(runAuditSimulation(db, scenario, target_record_id ? String(target_record_id) : undefined));
  });

  router.post(
    '/audit/clear-simulations',
    requireAuth(['SUPER_ADMIN', 'AUDITOR']),
    (_req, res) => {
      res.json(clearAuditSimulations(db));
    },
  );

  // Key Registry (Never expose private keys!)
  router.get('/keys', (_req, res) => {
    const issuerKeys = db
      .prepare(
        `SELECT k.kid, k.dept_id, d.short_name as dept_name, k.public_key_hex, k.status, k.created_at, k.last_used_at, k.signed_count, k.revoked_reason
         FROM issuer_keys k
         JOIN departments d ON d.dept_id = k.dept_id
         ORDER BY k.dept_id ASC, k.created_at DESC`,
      )
      .all();
    const logAuthority = db
      .prepare('SELECT log_id, public_key_hex, created_at FROM log_authorities')
      .get();
    res.json({
      demo_key_notice:
        'Demo Ed25519 keys are managed server-side for prototype signing. Production deployments require HSM / KMS-backed key custody.',
      issuer_keys: issuerKeys,
      log_authority: logAuthority,
    });
  });

  router.post(
    '/keys/:kid/rotate',
    requireAuth(['SUPER_ADMIN', 'DEPARTMENT_OFFICIAL']),
    (req: AuthedRequest, res) => {
      try {
        res.json(rotateDepartmentKey(db, req.actor!, req.params.kid));
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Key rotation failed' });
      }
    },
  );

  router.post(
    '/keys/:kid/revoke',
    requireAuth(['SUPER_ADMIN', 'DEPARTMENT_OFFICIAL']),
    (req: AuthedRequest, res) => {
      try {
        const reason = String(req.body?.reason || 'Suspected key compromise drill');
        res.json(revokeSigningKey(db, req.actor!, req.params.kid, reason));
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Key revocation failed' });
      }
    },
  );

  // Analytics & Report Exports
  router.get('/analytics', (_req, res) => {
    const leaves = getPublicLeafRows(db);
    const checkpoints = getAllCheckpoints(db).reverse();
    const verifications = db
      .prepare('SELECT * FROM verification_sessions ORDER BY verified_at DESC')
      .all() as Array<{ session_id: string; record_id: string; mode: string; outcome: string; verified_at: string }>;
    const audit = getAuditStatus(db);

    const deptAdoption = db
      .prepare(
        `SELECT d.dept_id, d.short_name as department,
           COUNT(DISTINCT r.record_id) as unique_records,
           COUNT(l.leaf_index) as total_commitments,
           SUM(CASE WHEN l.entry_kind = 'CORRECTED' THEN 1 ELSE 0 END) as corrections,
           SUM(CASE WHEN l.entry_kind = 'REVOKED' THEN 1 ELSE 0 END) as revocations
         FROM departments d
         LEFT JOIN records r ON r.dept_id = d.dept_id
         LEFT JOIN public_log_leaves l ON l.dept_id = d.dept_id
         GROUP BY d.dept_id`,
      )
      .all();

    const verifiedCount = verifications.filter((v) => v.outcome === 'VERIFIED').length;
    const successRate =
      verifications.length > 0 ? Math.round((verifiedCount / verifications.length) * 100) : 100;

    res.json({
      summary: {
        total_commitments: leaves.length,
        verification_success_rate: successRate,
        total_verifications: verifications.length,
        offline_verifications: verifications.filter((v) => v.mode === 'OFFLINE').length,
        corrected_records: leaves.filter((l) => l.entry_kind === 'CORRECTED').length,
        revoked_records: leaves.filter((l) => l.entry_kind === 'REVOKED').length,
        audit_alerts: audit.events.filter((e) => e.severity !== 'INFO').length,
        checkpoint_count: checkpoints.length,
      },
      department_adoption: deptAdoption,
      checkpoint_growth: checkpoints.map((c) => ({
        checkpoint: `CP #${c.checkpoint_id}`,
        tree_size: c.tree_size,
        witnesses: c.witness_signatures.filter((w) => w.status === 'SIGNED').length,
        timestamp: c.timestamp.slice(0, 10),
      })),
      verification_outcomes: verifications.slice(0, 20),
    });
  });

  router.get('/reports/:type', (req, res) => {
    const type = req.params.type;
    const generatedAt = new Date().toISOString();

    if (type === 'public-log') {
      const leaves = getPublicLeafRows(db).map((r) => ({
        leaf_index: r.leaf_index,
        ...toPublicLeafObject(r),
        leaf_hash: r.leaf_hash,
        checkpoint_id: r.checkpoint_id,
        committed_at: r.committed_at,
      }));
      res.json({ report_type: 'public-log', generated_at: generatedAt, zero_pii_verified: true, rows: leaves });
      return;
    }
    if (type === 'audit') {
      res.json({ report_type: 'audit', generated_at: generatedAt, ...getAuditStatus(db) });
      return;
    }
    if (type === 'checkpoints') {
      res.json({ report_type: 'checkpoints', generated_at: generatedAt, checkpoints: getAllCheckpoints(db) });
      return;
    }
    if (type === 'verifications') {
      const sessionsList = db.prepare('SELECT * FROM verification_sessions ORDER BY verified_at DESC').all();
      res.json({ report_type: 'verifications', generated_at: generatedAt, sessions: sessionsList });
      return;
    }
    if (type === 'departments') {
      const stats = db
        .prepare(
          `SELECT d.dept_id, d.name, d.jurisdiction,
             COUNT(l.leaf_index) as commitments,
             COUNT(DISTINCT r.record_id) as unique_records
           FROM departments d
           LEFT JOIN records r ON r.dept_id = d.dept_id
           LEFT JOIN public_log_leaves l ON l.dept_id = d.dept_id
           GROUP BY d.dept_id`,
        )
        .all();
      res.json({ report_type: 'departments', generated_at: generatedAt, departments: stats });
      return;
    }
    res.status(404).json({ error: 'Unknown report type.' });
  });

  // Reset Demo Data
  router.post('/demo/reset', (_req, res) => {
    seedDemoDatabase(db, true);
    res.json({
      reset: true,
      message: 'Demo database restored to clean initial Maharashtra baseline (15 leaves, 3 checkpoints, HEALTHY audit state).',
      offline_consistency_notice: OFFLINE_CONSISTENCY_NOTICE,
    });
  });

  return router;
}
