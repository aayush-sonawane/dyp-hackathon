import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(dbPath?: string): DatabaseSync {
  const target = dbPath ?? path.resolve(process.cwd(), 'data', 'govct.sqlite');
  if (target !== ':memory:') {
    fs.mkdirSync(path.dirname(target), { recursive: true });
  }
  const db = new DatabaseSync(target);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  initSchema(db);
  return db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      dept_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      jurisdiction TEXT NOT NULL,
      description TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS issuer_keys (
      kid TEXT PRIMARY KEY,
      dept_id TEXT NOT NULL,
      public_key_hex TEXT NOT NULL,
      private_key_hex_demo TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'RETIRED', 'REVOKED')),
      created_at TEXT NOT NULL,
      last_used_at TEXT,
      signed_count INTEGER NOT NULL DEFAULT 0,
      revoked_reason TEXT,
      FOREIGN KEY (dept_id) REFERENCES departments(dept_id)
    );

    CREATE TABLE IF NOT EXISTS log_authorities (
      log_id TEXT PRIMARY KEY,
      public_key_hex TEXT NOT NULL,
      private_key_hex_demo TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS checkpoints (
      checkpoint_id INTEGER PRIMARY KEY AUTOINCREMENT,
      log_id TEXT NOT NULL,
      tree_size INTEGER NOT NULL,
      root_hash TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      log_signature TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (log_id) REFERENCES log_authorities(log_id)
    );

    CREATE TABLE IF NOT EXISTS witnesses (
      witness_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      organization TEXT NOT NULL,
      public_key_hex TEXT NOT NULL,
      private_key_hex_demo TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'INACTIVE')),
      last_signed_checkpoint_id INTEGER,
      last_signed_tree_size INTEGER NOT NULL DEFAULT 0,
      last_signed_root_hash TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS witness_signatures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      checkpoint_id INTEGER NOT NULL,
      witness_id TEXT NOT NULL,
      signature_hex TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('SIGNED', 'REJECTED')),
      reason TEXT,
      signed_at TEXT NOT NULL,
      FOREIGN KEY (checkpoint_id) REFERENCES checkpoints(checkpoint_id),
      FOREIGN KEY (witness_id) REFERENCES witnesses(witness_id)
    );

    CREATE TABLE IF NOT EXISTS records (
      record_id TEXT PRIMARY KEY,
      dept_id TEXT NOT NULL,
      record_category TEXT NOT NULL CHECK (record_category IN ('CERTIFICATE', 'RTI_REPLY', 'LAND_RECORD', 'LICENCE')),
      current_version TEXT NOT NULL,
      current_status TEXT NOT NULL CHECK (current_status IN ('ISSUED', 'CORRECTED', 'REVOKED')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (dept_id) REFERENCES departments(dept_id)
    );

    CREATE TABLE IF NOT EXISTS record_payloads (
      payload_id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_id TEXT NOT NULL,
      version_label TEXT NOT NULL,
      canonical_payload_json TEXT NOT NULL,
      salt_hex TEXT NOT NULL,
      issuer_signature_hex TEXT NOT NULL,
      kid TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (record_id) REFERENCES records(record_id),
      FOREIGN KEY (kid) REFERENCES issuer_keys(kid)
    );

    CREATE TABLE IF NOT EXISTS public_log_leaves (
      leaf_index INTEGER PRIMARY KEY,
      dept_id TEXT NOT NULL,
      kid TEXT NOT NULL,
      record_id TEXT NOT NULL,
      record_category TEXT NOT NULL CHECK (record_category IN ('CERTIFICATE', 'RTI_REPLY', 'LAND_RECORD', 'LICENCE')),
      version_label TEXT NOT NULL,
      entry_kind TEXT NOT NULL CHECK (entry_kind IN ('ISSUED', 'CORRECTED', 'REVOKED')),
      supersedes_record_id TEXT,
      supersedes_leaf_index INTEGER,
      commitment_hash TEXT NOT NULL,
      metadata_json TEXT NOT NULL,
      leaf_hash TEXT NOT NULL,
      checkpoint_id INTEGER NOT NULL,
      committed_at TEXT NOT NULL,
      FOREIGN KEY (dept_id) REFERENCES departments(dept_id),
      FOREIGN KEY (kid) REFERENCES issuer_keys(kid),
      FOREIGN KEY (record_id) REFERENCES records(record_id),
      FOREIGN KEY (checkpoint_id) REFERENCES checkpoints(checkpoint_id)
    );

    CREATE TABLE IF NOT EXISTS merkle_nodes (
      node_id TEXT PRIMARY KEY,
      checkpoint_id INTEGER NOT NULL,
      depth INTEGER NOT NULL,
      start_leaf INTEGER NOT NULL,
      end_leaf INTEGER NOT NULL,
      node_hash TEXT NOT NULL,
      FOREIGN KEY (checkpoint_id) REFERENCES checkpoints(checkpoint_id)
    );

    CREATE TABLE IF NOT EXISTS record_lineage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_id TEXT NOT NULL,
      version_label TEXT NOT NULL,
      entry_kind TEXT NOT NULL CHECK (entry_kind IN ('ISSUED', 'CORRECTED', 'REVOKED')),
      leaf_index INTEGER NOT NULL,
      commitment_hash TEXT NOT NULL,
      supersedes_record_id TEXT,
      supersedes_leaf_index INTEGER,
      reason TEXT NOT NULL,
      issuer_kid TEXT NOT NULL,
      committed_at TEXT NOT NULL,
      FOREIGN KEY (record_id) REFERENCES records(record_id),
      FOREIGN KEY (leaf_index) REFERENCES public_log_leaves(leaf_index)
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      event_id TEXT PRIMARY KEY,
      threat_type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
      affected_record_id TEXT,
      affected_checkpoint_id INTEGER,
      monitor_result TEXT NOT NULL,
      evidence_json TEXT NOT NULL,
      is_simulation INTEGER NOT NULL DEFAULT 0,
      detected_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verification_sessions (
      session_id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('ONLINE', 'OFFLINE', 'QR')),
      outcome TEXT NOT NULL,
      details_json TEXT NOT NULL,
      verified_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN', 'DEPARTMENT_OFFICIAL', 'WITNESS', 'AUDITOR', 'CITIZEN')),
      dept_id TEXT,
      witness_id TEXT,
      email TEXT NOT NULL,
      title TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      related_record_id TEXT,
      related_checkpoint_id INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_leaves_record_id ON public_log_leaves(record_id);
    CREATE INDEX IF NOT EXISTS idx_leaves_dept_id ON public_log_leaves(dept_id);
    CREATE INDEX IF NOT EXISTS idx_lineage_record_id ON record_lineage(record_id);
    CREATE INDEX IF NOT EXISTS idx_payloads_record_id ON record_payloads(record_id);
    CREATE INDEX IF NOT EXISTS idx_witness_sigs_cp ON witness_signatures(checkpoint_id);
    CREATE INDEX IF NOT EXISTS idx_audit_events_time ON audit_events(detected_at);
  `);
}

export function clearAllTables(db: DatabaseSync): void {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    DELETE FROM activity_logs;
    DELETE FROM verification_sessions;
    DELETE FROM audit_events;
    DELETE FROM record_lineage;
    DELETE FROM merkle_nodes;
    DELETE FROM public_log_leaves;
    DELETE FROM record_payloads;
    DELETE FROM records;
    DELETE FROM witness_signatures;
    DELETE FROM checkpoints;
    DELETE FROM witnesses;
    DELETE FROM issuer_keys;
    DELETE FROM log_authorities;
    DELETE FROM users;
    DELETE FROM departments;
    DELETE FROM sqlite_sequence;
    PRAGMA foreign_keys = ON;
  `);
}
