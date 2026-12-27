import type { DatabaseSync } from 'node:sqlite';
import {
  assertZeroPiiLeaf,
  canonicalizeJson,
  computeSaltedCommitment,
  generateEd25519Keypair,
  generateSaltHex,
  signCheckpoint,
  signCommitment,
  signWitnessCheckpoint,
} from '../crypto/core.ts';
import {
  buildMerkleTreeVisualization,
  computeLeafHash,
  computeMerkleRoot,
  generateConsistencyProof,
  verifyConsistencyProof,
} from '../crypto/merkle.ts';
import type { DepartmentId, EntryKind, PublicLeaf, RecordCategory } from '../crypto/types.ts';
import { clearAllTables } from './db.ts';

export const LOG_ID = 'govct-in-mh-log-2026';

interface SeedEntry {
  record_id: string;
  dept_id: DepartmentId;
  kid: string;
  record_category: RecordCategory;
  version_label: string;
  entry_kind: EntryKind;
  supersedes_record_id: string | null;
  supersedes_leaf_index: number | null;
  reason: string;
  committed_at: string;
  payload: Record<string, unknown>;
  metadata: Record<string, string | number | boolean>;
}

export function seedDemoDatabase(db: DatabaseSync, forceReset = false): void {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM departments').get() as { cnt: number };
  if (existing.cnt > 0 && !forceReset) {
    return;
  }

  clearAllTables(db);

  const nowBase = '2026-11-28T09:00:00.000Z';

  // 1. Departments
  const insertDept = db.prepare(`
    INSERT INTO departments (dept_id, name, short_name, jurisdiction, description, contact_email, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const departments = [
    [
      'REV-MH',
      'Revenue Department, Maharashtra',
      'Revenue',
      'State of Maharashtra — Land & Property Registry',
      'Maintains 7/12 extracts, land mutation records (Ferfar), NA permissions, and revenue ownership certificates.',
      'records-revenue@mahagov-demo.in',
      nowBase,
    ],
    [
      'MUNI-MH',
      'Municipal Corporation Registry',
      'Municipal',
      'Pune & MMR Urban Local Bodies',
      'Issues shop & establishment trade licences, building commencement permissions, and municipal tax clearances.',
      'licensing-muni@mahagov-demo.in',
      nowBase,
    ],
    [
      'EDU-MH',
      'Department of Higher & School Education',
      'Education',
      'Maharashtra State Board & Public Universities',
      'Issues academic passing certificates, bonafide student certificates, and official transfer certificates.',
      'registrar-edu@mahagov-demo.in',
      nowBase,
    ],
    [
      'RTI-MH',
      'State RTI Public Information Cell',
      'RTI',
      'Maharashtra State Public Authorities (RTI Act, 2005)',
      'Logs tamper-evident RTI reply commitments and administrative disposals while protecting applicant identity off-log.',
      'pio-rti@mahagov-demo.in',
      nowBase,
    ],
  ];
  for (const d of departments) {
    insertDept.run(...d);
  }

  // 2. Demo Users (Role-based accounts clearly marked as demo)
  const insertUser = db.prepare(`
    INSERT INTO users (user_id, username, display_name, role, dept_id, witness_id, email, title)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const users = [
    ['usr-admin', 'admin.govct', 'Dr. Vikram Kulkarni (Demo)', 'SUPER_ADMIN', null, null, 'admin-demo@govct.in', 'State Transparency Administrator'],
    ['usr-rev', 'official.revenue', 'Smt. Anjali Deshmukh (Demo)', 'DEPARTMENT_OFFICIAL', 'REV-MH', null, 'tehsildar-demo@rev-mh.in', 'Sub-Divisional Revenue Officer, Pune'],
    ['usr-muni', 'official.municipal', 'Shri Rajesh Patwardhan (Demo)', 'DEPARTMENT_OFFICIAL', 'MUNI-MH', null, 'ward-officer-demo@muni-mh.in', 'Deputy Municipal Commissioner (Licensing)'],
    ['usr-edu', 'official.education', 'Prof. Meera Joshi (Demo)', 'DEPARTMENT_OFFICIAL', 'EDU-MH', null, 'controller-demo@edu-mh.in', 'Joint Controller of Examinations'],
    ['usr-rti', 'official.rti', 'ShriPrakash Sawant (Demo)', 'DEPARTMENT_OFFICIAL', 'RTI-MH', null, 'pio-demo@rti-mh.in', 'Public Information Officer (State Cell)'],
    ['usr-witness', 'witness.nic', 'NIC Audit Witness Operator (Demo)', 'WITNESS', null, 'WITNESS-NIC-IN', 'witness-demo@nic-audit.in', 'Independent Witness Co-Signer'],
    ['usr-auditor', 'auditor.cag', 'Kavita Nair, IA&AS (Demo)', 'AUDITOR', null, null, 'auditor-demo@civic-audit.in', 'Independent Cryptographic Auditor'],
    ['usr-citizen', 'citizen.public', 'Public Citizen Verifier', 'CITIZEN', null, null, 'citizen@public.in', 'Citizen / Independent Verifier'],
  ];
  for (const u of users) {
    insertUser.run(...u);
  }

  // 3. Log Authority Key
  const logKp = generateEd25519Keypair();
  db.prepare(`
    INSERT INTO log_authorities (log_id, public_key_hex, private_key_hex_demo, created_at)
    VALUES (?, ?, ?, ?)
  `).run(LOG_ID, logKp.publicKeyHex, logKp.privateKeyHex, nowBase);

  // 4. Department Issuer Keys (ACTIVE, RETIRED, REVOKED)
  const insertKey = db.prepare(`
    INSERT INTO issuer_keys (kid, dept_id, public_key_hex, private_key_hex_demo, status, created_at, last_used_at, signed_count, revoked_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const rev2025Kp = generateEd25519Keypair();
  const rev2026Kp = generateEd25519Keypair();
  const muni2024Kp = generateEd25519Keypair();
  const muni2026Kp = generateEd25519Keypair();
  const edu2026Kp = generateEd25519Keypair();
  const rti2026Kp = generateEd25519Keypair();

  const keyPrivateMap: Record<string, string> = {
    'REV-MH-K2025-01': rev2025Kp.privateKeyHex,
    'REV-MH-K2026-01': rev2026Kp.privateKeyHex,
    'MUNI-MH-K2024-COMP': muni2024Kp.privateKeyHex,
    'MUNI-MH-K2026-01': muni2026Kp.privateKeyHex,
    'EDU-MH-K2026-01': edu2026Kp.privateKeyHex,
    'RTI-MH-K2026-01': rti2026Kp.privateKeyHex,
  };

  insertKey.run('REV-MH-K2025-01', 'REV-MH', rev2025Kp.publicKeyHex, rev2025Kp.privateKeyHex, 'RETIRED', '2025-01-10T00:00:00.000Z', '2026-11-29T10:00:00.000Z', 0, null);
  insertKey.run('REV-MH-K2026-01', 'REV-MH', rev2026Kp.publicKeyHex, rev2026Kp.privateKeyHex, 'ACTIVE', '2026-01-01T00:00:00.000Z', null, 0, null);
  insertKey.run('MUNI-MH-K2024-COMP', 'MUNI-MH', muni2024Kp.publicKeyHex, muni2024Kp.privateKeyHex, 'REVOKED', '2024-04-01T00:00:00.000Z', '2025-08-14T11:30:00.000Z', 0, 'Retired & revoked after scheduled key rotation drill; cannot sign new entries.');
  insertKey.run('MUNI-MH-K2026-01', 'MUNI-MH', muni2026Kp.publicKeyHex, muni2026Kp.privateKeyHex, 'ACTIVE', '2026-01-01T00:00:00.000Z', null, 0, null);
  insertKey.run('EDU-MH-K2026-01', 'EDU-MH', edu2026Kp.publicKeyHex, edu2026Kp.privateKeyHex, 'ACTIVE', '2026-01-01T00:00:00.000Z', null, 0, null);
  insertKey.run('RTI-MH-K2026-01', 'RTI-MH', rti2026Kp.publicKeyHex, rti2026Kp.privateKeyHex, 'ACTIVE', '2026-01-01T00:00:00.000Z', null, 0, null);

  // 5. Independent Witnesses
  const w1Kp = generateEd25519Keypair();
  const w2Kp = generateEd25519Keypair();
  const w3Kp = generateEd25519Keypair();
  const witnessDefs = [
    {
      witness_id: 'WITNESS-NIC-IN',
      name: 'NIC Audit Witness (Pune Node)',
      organization: 'National Informatics Centre — Independent Log Witness',
      kp: w1Kp,
    },
    {
      witness_id: 'WITNESS-CAG-OBS',
      name: 'Civic Transparency Observer (Mumbai Node)',
      organization: 'Maharashtra Public Accountability Consortium',
      kp: w2Kp,
    },
    {
      witness_id: 'WITNESS-IITB-LOG',
      name: 'Academic Cryptography Witness (IIT-B)',
      organization: 'TrustLab Cryptographic Transparency Node',
      kp: w3Kp,
    },
  ];
  const insertWitness = db.prepare(`
    INSERT INTO witnesses (witness_id, name, organization, public_key_hex, private_key_hex_demo, status, last_signed_checkpoint_id, last_signed_tree_size, last_signed_root_hash, created_at)
    VALUES (?, ?, ?, ?, ?, 'ACTIVE', NULL, 0, NULL, ?)
  `);
  for (const w of witnessDefs) {
    insertWitness.run(w.witness_id, w.name, w.organization, w.kp.publicKeyHex, w.kp.privateKeyHex, nowBase);
  }

  // 6. 15 realistic append-only entries across 12 records and 3 checkpoints (5, 10, 15)
  const seedEntries: SeedEntry[] = [
    // --- Batch 1 (Leaves 0..4 -> Checkpoint 1) ---
    {
      record_id: 'LAND-MH-2026-001',
      dept_id: 'REV-MH',
      kid: 'REV-MH-K2025-01',
      record_category: 'LAND_RECORD',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'Initial 7/12 Land Extract Issuance',
      committed_at: '2026-12-01T09:15:00.000Z',
      payload: {
        record_id: 'LAND-MH-2026-001',
        owner_name: 'Suresh Raghunath Kulkarni',
        village: 'Kharadi',
        taluka: 'Haveli',
        district: 'Pune',
        survey_number: '114/2A',
        area_hectares: '1.20',
        record_date: '2026-12-01',
        issuing_authority: 'Tehsildar Office, Haveli, Pune',
      },
      metadata: {
        district: 'Pune',
        taluka: 'Haveli',
        record_sub_type: '7/12 Land Extract',
        financial_year: '2026-27',
      },
    },
    {
      record_id: 'REV-CERT-2026-002',
      dept_id: 'REV-MH',
      kid: 'REV-MH-K2026-01',
      record_category: 'CERTIFICATE',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'Non-Agricultural Land Conversion Order',
      committed_at: '2026-12-01T11:20:00.000Z',
      payload: {
        record_id: 'REV-CERT-2026-002',
        owner_name: 'Pratibha Ashok Bhosale',
        village: 'Wai',
        taluka: 'Wai',
        district: 'Satara',
        survey_number: '88/1',
        record_date: '2026-12-01',
        issuing_authority: 'Collector Office, Satara',
      },
      metadata: {
        district: 'Satara',
        taluka: 'Wai',
        record_sub_type: 'NA Conversion Certificate',
        financial_year: '2026-27',
      },
    },
    {
      record_id: 'MUNI-LIC-2026-001',
      dept_id: 'MUNI-MH',
      kid: 'MUNI-MH-K2026-01',
      record_category: 'LICENCE',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'Annual Trade Licence Issuance',
      committed_at: '2026-12-02T10:05:00.000Z',
      payload: {
        record_id: 'MUNI-LIC-2026-001',
        licence_type: 'Shop & Food Establishment Trade Licence',
        business_name: 'Sahyadri Agro Foods Pvt. Ltd.',
        owner_name: 'Nikhil Vinayak Gokhale',
        location: 'Shivajinagar Ward 14, Pune',
        issue_date: '2026-12-02',
        validity_date: '2027-03-31',
        issuing_authority: 'Pune Municipal Corporation — Licensing Wing',
      },
      metadata: {
        municipality: 'Pune Municipal Corporation',
        ward: 'Shivajinagar-14',
        licence_class: 'Trade Licence',
      },
    },
    {
      record_id: 'EDU-CERT-2026-001',
      dept_id: 'EDU-MH',
      kid: 'EDU-MH-K2026-01',
      record_category: 'CERTIFICATE',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'HSC Passing Certificate Verification Commit',
      committed_at: '2026-12-02T14:30:00.000Z',
      payload: {
        record_id: 'EDU-CERT-2026-001',
        certificate_type: 'Higher Secondary Passing Certificate (HSC)',
        student_name: 'Aarav Milind Joshi',
        institution: 'Fergusson Junior College, Pune',
        issue_date: '2026-12-02',
        academic_year: '2025-26',
        issuing_authority: 'MSBSHSE Pune Divisional Board',
      },
      metadata: {
        board: 'MSBSHSE',
        division: 'Pune',
        certificate_sub_type: 'HSC Passing Certificate',
        academic_year: '2025-26',
      },
    },
    {
      record_id: 'RTI-REPLY-2026-001',
      dept_id: 'RTI-MH',
      kid: 'RTI-MH-K2026-01',
      record_category: 'RTI_REPLY',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'Section 7(1) RTI Disclosure Commitment',
      committed_at: '2026-12-02T17:10:00.000Z',
      payload: {
        record_id: 'RTI-REPLY-2026-001',
        rti_reference_number: 'MH-PWD-RTI-2026-8841',
        applicant_name: 'Rohan Vivek Shinde',
        department: 'Public Works Division, Pune',
        response_date: '2026-12-02',
        response_category: 'Road Tender Expenditure Disclosure',
        disclosure_summary: 'Itemized bill-of-quantities for NH-48 service road resurfacing released under Section 7(1).',
        issuing_authority: 'Public Information Officer, PWD Pune',
      },
      metadata: {
        authority_zone: 'Pune PWD',
        rti_section: 'Section 7(1)',
        response_category: 'Infrastructure Tender Disclosure',
      },
    },

    // --- Batch 2 (Leaves 5..9 -> Checkpoint 2) ---
    {
      record_id: 'MUNI-PERM-2026-002',
      dept_id: 'MUNI-MH',
      kid: 'MUNI-MH-K2026-01',
      record_category: 'LICENCE',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'Building Commencement Certificate',
      committed_at: '2026-12-03T10:15:00.000Z',
      payload: {
        record_id: 'MUNI-PERM-2026-002',
        licence_type: 'Building Commencement Permission',
        business_name: 'Konkan Civic Logistics Hub',
        owner_name: 'Devika Sanjay Rane',
        location: 'Ghodbunder Road Sector 5, Thane',
        issue_date: '2026-12-03',
        validity_date: '2029-12-02',
        issuing_authority: 'Thane Municipal Corporation — Town Planning',
      },
      metadata: {
        municipality: 'Thane Municipal Corporation',
        ward: 'Majiwada-05',
        licence_class: 'Building Permission',
      },
    },
    {
      record_id: 'EDU-BON-2026-002',
      dept_id: 'EDU-MH',
      kid: 'EDU-MH-K2026-01',
      record_category: 'CERTIFICATE',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'University Bonafide Student Certificate',
      committed_at: '2026-12-03T13:00:00.000Z',
      payload: {
        record_id: 'EDU-BON-2026-002',
        certificate_type: 'Bonafide Student Certificate',
        student_name: 'Sneha Pramod Deshpande',
        institution: 'COEP Technological University, Pune',
        issue_date: '2026-12-03',
        academic_year: '2026-27',
        issuing_authority: 'Academic Registrar, COEP Tech Pune',
      },
      metadata: {
        board: 'COEP Tech University',
        division: 'Pune',
        certificate_sub_type: 'Bonafide Certificate',
        academic_year: '2026-27',
      },
    },
    {
      record_id: 'RTI-REPLY-2026-002',
      dept_id: 'RTI-MH',
      kid: 'RTI-MH-K2026-01',
      record_category: 'RTI_REPLY',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'Municipal Water Audit RTI Reply',
      committed_at: '2026-12-03T16:40:00.000Z',
      payload: {
        record_id: 'RTI-REPLY-2026-002',
        rti_reference_number: 'MH-WSD-RTI-2026-4102',
        applicant_name: 'Manisha Sharad Pawar',
        department: 'Municipal Water Supply Board, Nashik',
        response_date: '2026-12-03',
        response_category: 'Water Quality & Supply Schedule Audit',
        disclosure_summary: 'Monthly turbidity lab reports and ward-wise distribution schedule furnished.',
        issuing_authority: 'PIO, Nashik Water Supply Division',
      },
      metadata: {
        authority_zone: 'Nashik Water Board',
        rti_section: 'Section 6(1)/7(1)',
        response_category: 'Utility Quality Audit',
      },
    },
    {
      record_id: 'MUNI-CERT-2026-003',
      dept_id: 'MUNI-MH',
      kid: 'MUNI-MH-K2026-01',
      record_category: 'CERTIFICATE',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'Initial Property Tax Clearance Certificate',
      committed_at: '2026-12-04T09:30:00.000Z',
      payload: {
        record_id: 'MUNI-CERT-2026-003',
        licence_type: 'Property Tax No-Dues Certificate',
        business_name: 'Deccan Heritage Arcade',
        owner_name: 'Vikramaditya More',
        location: 'Deccan Gymkhana, Pune',
        issue_date: '2026-12-04',
        validity_date: '2027-03-31',
        issuing_authority: 'PMC Property Tax Assessment Cell',
      },
      metadata: {
        municipality: 'Pune Municipal Corporation',
        ward: 'Deccan-08',
        licence_class: 'Tax Clearance Certificate',
      },
    },
    {
      // Correction v2 for LAND-MH-2026-001 (leaf 0)
      record_id: 'LAND-MH-2026-001',
      dept_id: 'REV-MH',
      kid: 'REV-MH-K2026-01',
      record_category: 'LAND_RECORD',
      version_label: 'v2',
      entry_kind: 'CORRECTED',
      supersedes_record_id: 'LAND-MH-2026-001',
      supersedes_leaf_index: 0,
      reason: 'Survey area clerical correction: 1.20 Ha updated to 1.24 Ha per Taluka Inspector resurvey order #REV-492.',
      committed_at: '2026-12-04T15:10:00.000Z',
      payload: {
        record_id: 'LAND-MH-2026-001',
        owner_name: 'Suresh Raghunath Kulkarni',
        village: 'Kharadi',
        taluka: 'Haveli',
        district: 'Pune',
        survey_number: '114/2A',
        area_hectares: '1.24',
        correction_order_ref: 'REV-HAVELI-492/2026',
        record_date: '2026-12-04',
        issuing_authority: 'Sub-Divisional Officer, Haveli, Pune',
      },
      metadata: {
        district: 'Pune',
        taluka: 'Haveli',
        record_sub_type: '7/12 Land Extract (Corrected)',
        financial_year: '2026-27',
      },
    },

    // --- Batch 3 (Leaves 10..14 -> Checkpoint 3) ---
    {
      record_id: 'REV-MUT-2026-003',
      dept_id: 'REV-MH',
      kid: 'REV-MH-K2026-01',
      record_category: 'LAND_RECORD',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'Mutation Extract Ferfar #4418 Certified',
      committed_at: '2026-12-05T10:00:00.000Z',
      payload: {
        record_id: 'REV-MUT-2026-003',
        owner_name: 'Ganesh Baburao Patil',
        village: 'Adgaon',
        taluka: 'Nashik',
        district: 'Nashik',
        survey_number: '209/3B',
        mutation_number: '4418',
        record_date: '2026-12-05',
        issuing_authority: 'Circle Officer, Adgaon, Nashik',
      },
      metadata: {
        district: 'Nashik',
        taluka: 'Nashik',
        record_sub_type: 'Mutation Extract (Ferfar)',
        financial_year: '2026-27',
      },
    },
    {
      record_id: 'EDU-TC-2026-003',
      dept_id: 'EDU-MH',
      kid: 'EDU-MH-K2026-01',
      record_category: 'CERTIFICATE',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'Official University Transfer Certificate',
      committed_at: '2026-12-05T12:20:00.000Z',
      payload: {
        record_id: 'EDU-TC-2026-003',
        certificate_type: 'Official Transfer Certificate',
        student_name: 'Tanvi Santosh Kale',
        institution: 'Savitribai Phule Pune University',
        issue_date: '2026-12-05',
        academic_year: '2026-27',
        issuing_authority: 'Registrar Office, SPPU Pune',
      },
      metadata: {
        board: 'Savitribai Phule Pune University',
        division: 'Pune',
        certificate_sub_type: 'Transfer Certificate',
        academic_year: '2026-27',
      },
    },
    {
      record_id: 'RTI-REPLY-2026-003',
      dept_id: 'RTI-MH',
      kid: 'RTI-MH-K2026-01',
      record_category: 'RTI_REPLY',
      version_label: 'v1',
      entry_kind: 'ISSUED',
      supersedes_record_id: null,
      supersedes_leaf_index: null,
      reason: 'School Grant Utilization RTI Reply',
      committed_at: '2026-12-05T15:45:00.000Z',
      payload: {
        record_id: 'RTI-REPLY-2026-003',
        rti_reference_number: 'MH-EDU-RTI-2026-3319',
        applicant_name: 'Amol Tukaram Jadhav',
        department: 'District Education Officer, Nagpur',
        response_date: '2026-12-05',
        response_category: 'School Infrastructure Grant Utilization',
        disclosure_summary: 'District Zilla Parishad school solar & laboratory grant disbursements released.',
        issuing_authority: 'PIO, District Education Office, Nagpur',
      },
      metadata: {
        authority_zone: 'Nagpur DEO',
        rti_section: 'Section 7(1)',
        response_category: 'Grant Utilization Disclosure',
      },
    },
    {
      // Correction v2 for MUNI-LIC-2026-001 (leaf 2)
      record_id: 'MUNI-LIC-2026-001',
      dept_id: 'MUNI-MH',
      kid: 'MUNI-MH-K2026-01',
      record_category: 'LICENCE',
      version_label: 'v2',
      entry_kind: 'CORRECTED',
      supersedes_record_id: 'MUNI-LIC-2026-001',
      supersedes_leaf_index: 2,
      reason: 'Validity date extended to 2028-03-31 following multi-year renewal fee receipt #PMC-90211.',
      committed_at: '2026-12-06T08:15:00.000Z',
      payload: {
        record_id: 'MUNI-LIC-2026-001',
        licence_type: 'Shop & Food Establishment Trade Licence',
        business_name: 'Sahyadri Agro Foods Pvt. Ltd.',
        owner_name: 'Nikhil Vinayak Gokhale',
        location: 'Shivajinagar Ward 14, Pune',
        issue_date: '2026-12-02',
        validity_date: '2028-03-31',
        renewal_receipt: 'PMC-90211',
        issuing_authority: 'Pune Municipal Corporation — Licensing Wing',
      },
      metadata: {
        municipality: 'Pune Municipal Corporation',
        ward: 'Shivajinagar-14',
        licence_class: 'Trade Licence (Multi-Year Renewal)',
      },
    },
    {
      // Revocation for MUNI-CERT-2026-003 (leaf 8)
      record_id: 'MUNI-CERT-2026-003',
      dept_id: 'MUNI-MH',
      kid: 'MUNI-MH-K2026-01',
      record_category: 'CERTIFICATE',
      version_label: 'revoked',
      entry_kind: 'REVOKED',
      supersedes_record_id: 'MUNI-CERT-2026-003',
      supersedes_leaf_index: 8,
      reason: 'Revoked due to pending municipal assessment reassessment order #PMC-REV-118; duplicate certificate invalidated.',
      committed_at: '2026-12-06T09:45:00.000Z',
      payload: {
        record_id: 'MUNI-CERT-2026-003',
        revocation_order: 'PMC-REV-118',
        revocation_reason: 'Pending municipal assessment reassessment; prior no-dues certificate withdrawn.',
        effective_date: '2026-12-06',
        issuing_authority: 'PMC Property Tax Assessment Cell',
      },
      metadata: {
        municipality: 'Pune Municipal Corporation',
        ward: 'Deccan-08',
        licence_class: 'Revocation Order',
      },
    },
  ];

  const leafHashes: string[] = [];
  const preparedLeaves: Array<{
    leafIndex: number;
    entry: SeedEntry;
    salt: string;
    sig: string;
    commitment: string;
    leaf: PublicLeaf;
    leafHash: string;
    checkpointId: number;
  }> = [];

  for (let i = 0; i < seedEntries.length; i++) {
    const entry = seedEntries[i];
    const salt = generateSaltHex(16);
    const commitment = computeSaltedCommitment(salt, entry.payload);
    const sig = signCommitment(commitment, keyPrivateMap[entry.kid]);
    const leaf: PublicLeaf = {
      dept_id: entry.dept_id,
      kid: entry.kid,
      record_id: entry.record_id,
      record_category: entry.record_category,
      version_label: entry.version_label,
      entry_kind: entry.entry_kind,
      supersedes_record_id: entry.supersedes_record_id,
      supersedes_leaf_index: entry.supersedes_leaf_index,
      commitment_hash: commitment,
      metadata: entry.metadata,
    };
    assertZeroPiiLeaf(leaf);
    const leafHash = computeLeafHash(leaf);
    leafHashes.push(leafHash);

    const checkpointId = i < 5 ? 1 : i < 10 ? 2 : 3;
    preparedLeaves.push({
      leafIndex: i,
      entry,
      salt,
      sig,
      commitment,
      leaf,
      leafHash,
      checkpointId,
    });
  }

  // Build and persist Checkpoints 1 (size 5), 2 (size 10), 3 (size 15)
  const cpDefinitions = [
    { checkpoint_id: 1, size: 5, timestamp: '2026-12-02T18:00:00.000Z' },
    { checkpoint_id: 2, size: 10, timestamp: '2026-12-04T18:00:00.000Z' },
    { checkpoint_id: 3, size: 15, timestamp: '2026-12-06T10:00:00.000Z' },
  ];

  const insertCp = db.prepare(`
    INSERT INTO checkpoints (checkpoint_id, log_id, tree_size, root_hash, timestamp, log_signature, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'COSIGNED', ?)
  `);
  const insertNode = db.prepare(`
    INSERT OR REPLACE INTO merkle_nodes (node_id, checkpoint_id, depth, start_leaf, end_leaf, node_hash)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertWitnessSig = db.prepare(`
    INSERT INTO witness_signatures (checkpoint_id, witness_id, signature_hex, status, reason, signed_at)
    VALUES (?, ?, ?, 'SIGNED', ?, ?)
  `);
  const updateWitnessState = db.prepare(`
    UPDATE witnesses SET last_signed_checkpoint_id = ?, last_signed_tree_size = ?, last_signed_root_hash = ?
    WHERE witness_id = ?
  `);

  let prevSize = 0;
  let prevRoot = '';

  for (const cpDef of cpDefinitions) {
    const slice = leafHashes.slice(0, cpDef.size);
    const rootHash = computeMerkleRoot(slice);
    const cpPayload = {
      log_id: LOG_ID,
      tree_size: cpDef.size,
      root_hash: rootHash,
      timestamp: cpDef.timestamp,
    };
    const logSig = signCheckpoint(cpPayload, logKp.privateKeyHex);
    insertCp.run(cpDef.checkpoint_id, LOG_ID, cpDef.size, rootHash, cpDef.timestamp, logSig, cpDef.timestamp);

    const visual = buildMerkleTreeVisualization(slice);
    for (const node of visual.nodes) {
      insertNode.run(`cp${cpDef.checkpoint_id}-${node.id}`, cpDef.checkpoint_id, node.depth, node.startLeaf, node.endLeaf, node.hash);
    }

    // Witnesses verify consistency before co-signing
    let consistencyOk = true;
    if (prevSize > 0) {
      const cProof = generateConsistencyProof(slice, prevSize, cpDef.size);
      consistencyOk = cProof.from_root === prevRoot && verifyConsistencyProof(cProof);
    }
    if (!consistencyOk) {
      throw new Error('Seed consistency proof verification failed');
    }

    for (const w of witnessDefs) {
      // Let's have 2 witnesses sign all 3 checkpoints, and 3rd witness sign 1 & 2 (so 3rd witness can also be demonstrated co-signing or catching up!)
      if (w.witness_id === 'WITNESS-IITB-LOG' && cpDef.checkpoint_id === 3) {
        continue;
      }
      const wSig = signWitnessCheckpoint(w.witness_id, cpPayload, w.kp.privateKeyHex);
      insertWitnessSig.run(
        cpDef.checkpoint_id,
        w.witness_id,
        wSig,
        prevSize === 0 ? 'Initial genesis checkpoint verified.' : `Verified monotonic growth ${prevSize} -> ${cpDef.size} & RFC 6962 consistency proof.`,
        cpDef.timestamp,
      );
      updateWitnessState.run(cpDef.checkpoint_id, cpDef.size, rootHash, w.witness_id);
    }

    prevSize = cpDef.size;
    prevRoot = rootHash;
  }

  // Insert records, private payloads, public leaves, lineage, and update key usage counts
  const upsertRecord = db.prepare(`
    INSERT INTO records (record_id, dept_id, record_category, current_version, current_status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(record_id) DO UPDATE SET
      current_version = excluded.current_version,
      current_status = excluded.current_status,
      updated_at = excluded.updated_at
  `);
  const insertPayload = db.prepare(`
    INSERT INTO record_payloads (record_id, version_label, canonical_payload_json, salt_hex, issuer_signature_hex, kid, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertLeaf = db.prepare(`
    INSERT INTO public_log_leaves (
      leaf_index, dept_id, kid, record_id, record_category, version_label, entry_kind,
      supersedes_record_id, supersedes_leaf_index, commitment_hash, metadata_json, leaf_hash, checkpoint_id, committed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertLineage = db.prepare(`
    INSERT INTO record_lineage (
      record_id, version_label, entry_kind, leaf_index, commitment_hash,
      supersedes_record_id, supersedes_leaf_index, reason, issuer_kid, committed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const incKeyCount = db.prepare(`
    UPDATE issuer_keys SET signed_count = signed_count + 1, last_used_at = ? WHERE kid = ?
  `);

  for (const item of preparedLeaves) {
    const e = item.entry;
    upsertRecord.run(e.record_id, e.dept_id, e.record_category, e.version_label, e.entry_kind, e.committed_at, e.committed_at);
    insertPayload.run(e.record_id, e.version_label, canonicalizeJson(e.payload), item.salt, item.sig, e.kid, e.committed_at);
    insertLeaf.run(
      item.leafIndex,
      e.dept_id,
      e.kid,
      e.record_id,
      e.record_category,
      e.version_label,
      e.entry_kind,
      e.supersedes_record_id,
      e.supersedes_leaf_index,
      item.commitment,
      canonicalizeJson(e.metadata),
      item.leafHash,
      item.checkpointId,
      e.committed_at,
    );
    insertLineage.run(
      e.record_id,
      e.version_label,
      e.entry_kind,
      item.leafIndex,
      item.commitment,
      e.supersedes_record_id,
      e.supersedes_leaf_index,
      e.reason,
      e.kid,
      e.committed_at,
    );
    incKeyCount.run(e.committed_at, e.kid);
  }

  // Seed verification sessions & initial audit & activity logs
  const insertVerif = db.prepare(`
    INSERT INTO verification_sessions (session_id, record_id, mode, outcome, details_json, verified_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertVerif.run('ver-seed-1', 'EDU-CERT-2026-001', 'ONLINE', 'VERIFIED', JSON.stringify({ leaf_index: 3, checkpoint_id: 1 }), '2026-12-06T09:10:00.000Z');
  insertVerif.run('ver-seed-2', 'LAND-MH-2026-001', 'ONLINE', 'VERIFIED', JSON.stringify({ leaf_index: 9, checkpoint_id: 2 }), '2026-12-06T09:20:00.000Z');
  insertVerif.run('ver-seed-3', 'MUNI-CERT-2026-003', 'QR', 'REVOKED', JSON.stringify({ leaf_index: 14, checkpoint_id: 3 }), '2026-12-06T09:50:00.000Z');
  insertVerif.run('ver-seed-4', 'RTI-REPLY-2026-001', 'OFFLINE', 'VERIFIED', JSON.stringify({ leaf_index: 4, checkpoint_id: 1 }), '2026-12-06T10:05:00.000Z');

  db.prepare(`
    INSERT INTO audit_events (event_id, threat_type, severity, affected_record_id, affected_checkpoint_id, monitor_result, evidence_json, is_simulation, detected_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    'AUD-BASELINE-001',
    'PERIODIC_CONSISTENCY_CHECK',
    'INFO',
    null,
    3,
    'PASS — All 3 checkpoints, 15 leaves, and consistency proofs (5→10→15) verified.',
    JSON.stringify({ checked_checkpoints: [1, 2, 3], tree_size: 15, zero_pii_violations: 0 }),
    '2026-12-06T10:02:00.000Z',
  );

  const insertActivity = db.prepare(`
    INSERT INTO activity_logs (event_type, title, description, actor_role, related_record_id, related_checkpoint_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertActivity.run('RECORD_COMMITTED', 'Committed EDU-CERT-2026-001 (v1)', 'MSBSHSE Pune issued Higher Secondary Passing Certificate at Leaf #3.', 'DEPARTMENT_OFFICIAL', 'EDU-CERT-2026-001', 1, '2026-12-02T14:30:00.000Z');
  insertActivity.run('RECORD_CORRECTED', 'Corrected LAND-MH-2026-001 (v1 → v2)', 'Revenue Dept appended linked correction Leaf #9 superseding Leaf #0.', 'DEPARTMENT_OFFICIAL', 'LAND-MH-2026-001', 2, '2026-12-04T15:10:00.000Z');
  insertActivity.run('RECORD_CORRECTED', 'Corrected MUNI-LIC-2026-001 (v1 → v2)', 'Pune Municipal Corp appended renewal Leaf #13 superseding Leaf #2.', 'DEPARTMENT_OFFICIAL', 'MUNI-LIC-2026-001', 3, '2026-12-06T08:15:00.000Z');
  insertActivity.run('RECORD_REVOKED', 'Revoked MUNI-CERT-2026-003', 'PMC Property Tax Cell appended linked revocation Leaf #14 superseding Leaf #8.', 'DEPARTMENT_OFFICIAL', 'MUNI-CERT-2026-003', 3, '2026-12-06T09:45:00.000Z');
  insertActivity.run('CHECKPOINT_COSIGNED', 'Checkpoint #3 Co-Signed (Size 15)', 'Log authority and 2 independent witnesses co-signed tree size 15 after consistency verification.', 'WITNESS', null, 3, '2026-12-06T10:00:00.000Z');
  insertActivity.run('AUDIT_COMPLETED', 'Independent Monitor Check Passed', 'Verified append-only growth 5 → 10 → 15 and zero-PII compliance across all 15 leaves.', 'AUDITOR', null, 3, '2026-12-06T10:02:00.000Z');
}
