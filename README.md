# GovCT — Multi-Department Certificate Transparency & Tamper-Evident Public Records

**GovCT** is an interactive prototype for multi-department government certificate transparency across **Revenue (`REV-MH`)**, **Municipal Corporation (`MUNI-MH`)**, **Education (`EDU-MH`)**, and **RTI (`RTI-MH`)** registries in a Maharashtra civic context.

Rather than relying on a mutable departmental database or an issuer-only QR code, GovCT adds an **append-only Merkle transparency log** backed by salted SHA-256 commitments, Ed25519 digital signatures, witness co-signing, linked version lineage (`v1` → `v2` → `revoked`), offline JSON proof bundles, and isolated tamper/equivocation simulations.

---

## Key Capabilities

- **Zero-PII Public Transparency Log**: Public Merkle leaves store salted commitments (`SHA-256(salt || 0x00 || canonical_payload)`) and non-personal metadata only. Personal fields (`student_name`, `owner_name`, `aadhaar`, `email`, `address`, `pan`, etc.) are blocked from public leaves and kept off-log.
- **Append-Only Merkle Tree (RFC 6962)**: Domain-separated hashing (`0x00 || leaf_bytes` for leaves, `0x01 || left || right` for internal nodes) with real $O(\log N)$ inclusion proofs and consistency proofs (`0 < m <= n`).
- **Digital Signatures & Key Lifecycle**: Ed25519 signing keys managed per department with `ACTIVE`, `RETIRED`, and `REVOKED` states. Private keys are never returned by public APIs or rendered in the UI.
- **Linked Corrections & Revocations**: Records are never silently overwritten or deleted. Corrections and revocations append new linked leaves referencing prior entries via `supersedes_record_id` and `supersedes_leaf_index`.
- **Signed Checkpoints & Witness Co-Signing**: Independent witnesses verify log signatures, monotonic growth, and consistency proofs before co-signing checkpoints—and reject conflicting checkpoints.
- **Offline Proof Verification**: Generates downloadable `govct-offline-bundle.v1.json` bundles verified 100% locally in the browser with zero network requests, displaying the mandatory offline consistency notice.
- **Audit & Tamper Simulation Lab**: Four isolated sandbox simulations (`TAMPER`, `DELETION`, `REORDER`, `SPLIT_VIEW`) demonstrate tamper and equivocation detection without mutating the live log.
- **12-Step Interactive Guided Demo (`/guided-demo`)**: A standalone, isolated in-browser walkthrough following synthetic Degree Certificate `EDU-2026-0491` (**Aarav Sharma**) through issuance, cryptography, QR/offline bundle export, employer verification, `v1 → v2` correction, tamper detection, revocation, stale checkpoint handling, witness conflict detection, and simulated anomaly monitoring.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, TanStack Query 5, Recharts, Lucide Icons, Motion |
| Backend | Node.js (v22+), Express 4, TypeScript (`tsx` in dev, native Node type-stripping in `start`) |
| Database | SQLite via built-in `node:sqlite` (`DatabaseSync`, stored at `data/govct.sqlite`) |
| Cryptography | `@noble/ed25519` (v3) + `@noble/hashes` (SHA-256 / SHA-512) |
| QR Codes | `qrcode` |
| Tests | Built-in `node:test` runner executed via `tsx --test` |

> **Architecture Note**: This implementation adapts the conceptual Python/FastAPI/scikit-learn design into a unified full-stack Node.js 22 + Express + SQLite TypeScript application while preserving the `/v1/*` REST API contract and implementing real SHA-256, Ed25519, and RFC 6962 Merkle cryptography.

---

## Getting Started

### Prerequisites
- **Node.js v22+** (required for built-in `node:sqlite`)
- **npm** (or Bun)

### Installation
```bash
npm install
```

### Environment Variables
Copy `.env.example` if needed (none are required to run the core GovCT prototype):
- `PORT` — server port (defaults to `3000`)
- `NODE_ENV` — set to `production` when serving the built `dist/` bundle

### Run in Development
```bash
npm run dev
```
The Express server initializes and seeds `data/govct.sqlite` automatically on first run, mounts `/v1/*` API routes, and serves the React app via Vite middleware on `http://localhost:3000`.

### Build & Run in Production
```bash
npm run build
NODE_ENV=production npm start
```

### Type Checking & Tests
```bash
# TypeScript check
npm run lint

# Run all crypto, guided-demo, and backend service tests
npx --yes tsx --test src/crypto/crypto.test.ts src/guided-demo/engine.test.ts src/server/service.test.ts
```

---

## Project Structure

```text
├── server.ts                    # Express server + Vite middleware (dev) / dist (prod)
├── data/                        # SQLite database directory (auto-created & seeded)
├── src/
│   ├── App.tsx                  # React Router configuration
│   ├── index.css                # Tailwind CSS & typography theme variables
│   ├── crypto/                  # Shared cryptographic engine (Node + Browser)
│   │   ├── types.ts             # Domain types, PII blocklist, mandatory disclaimers
│   │   ├── core.ts              # Canonical JSON, CSPRNG salt, SHA-256, Ed25519, Zero-PII check
│   │   ├── merkle.ts            # RFC 6962 Merkle root, inclusion, consistency, visualization
│   │   ├── verifyBundle.ts      # Zero-network verifier for govct-offline-bundle.v1.json
│   │   └── crypto.test.ts       # Cryptographic unit tests
│   ├── server/                  # Backend API & persistence
│   │   ├── db.ts                # SQLite schema & helpers
│   │   ├── seed.ts              # Seeds 4 departments, 8 demo users, 15 leaves, 3 checkpoints
│   │   ├── service.ts           # Commit, verify, lineage, witness, audit & key operations
│   │   ├── routes.ts            # Express /v1/* REST router with Bearer demo auth
│   │   └── service.test.ts      # Backend integration tests
│   ├── guided-demo/             # Isolated 12-step Interactive Guided Demo
│   │   ├── types.ts             # Step metadata & sandbox interfaces
│   │   ├── engine.ts            # Isolated in-browser real-crypto sandbox & anomaly scorer
│   │   ├── engine.test.ts       # Guided demo unit tests
│   │   ├── DemoProgress.tsx     # Persistent numbered step bar (1–12)
│   │   ├── DemoStepLayout.tsx   # Guidance sidebar, context tips, navigation controls
│   │   └── steps/               # Individual components for Steps 1–12
│   ├── components/              # Shared UI (Layout, MerkleTreeExplorer, HashDisplay, StatusChip)
│   ├── context/                 # AuthContext (in-memory Bearer session) & ToastContext
│   ├── lib/                     # API fetch & JSON download helpers
│   └── pages/                   # All application views
└── package.json
```

---

## Application Routes

| Route | Description |
| --- | --- |
| `/` | **Overview** — Global integrity status, **Experience Guided Demo** button, 5 quick Hackathon Walkthrough shortcuts, KPIs, charts, recent activity, and **Reset Demo Data** |
| `/guided-demo` | **Interactive Guided Demo** — Complete 12-step certificate lifecycle walkthrough in an isolated sandbox |
| `/departments` | Department registries, signing keys, and committed leaves (`REV-MH`, `MUNI-MH`, `EDU-MH`, `RTI-MH`) |
| `/issue` | Official portal to issue `v1`, append `v2+` corrections, or log revocations (with QR code & bundle export) |
| `/log` | Public Zero-PII append-only transparency log with filters and interactive Merkle tree explorer |
| `/verify` | Citizen verification portal checking commitment, signature, inclusion proof, checkpoint, and lineage |
| `/lineage/:recordId` | Append-only version timeline (`v1` → `v2` → `revoked`) |
| `/checkpoints` | Signed checkpoint history and interactive RFC 6962 consistency proof comparator |
| `/witnesses` | Witness directory, co-signature history, and inconsistent checkpoint rejection testing |
| `/audit` | Live integrity check and 4 isolated tamper simulations (`TAMPER`, `DELETION`, `REORDER`, `SPLIT_VIEW`) |
| `/keys` | Public key registry and key rotation/revocation controls (`ACTIVE`, `RETIRED`, `REVOKED`) |
| `/offline` | Zero-network verifier for uploaded `govct-offline-bundle.v1.json` files (with tamper demo mode) |
| `/analytics` | Adoption metrics, checkpoint growth, verification outcomes, and JSON report exports |
| `/settings` | Legal boundaries, privacy rules (DPDPA 2023 / IT Act 2000 / BSA 2023 context), and demo controls |
| `/login` | Passwordless demo role-switcher (select any seeded account) |

---

## Seeded Baseline & Demo Accounts

On first launch (or when clicking **Reset Demo Data** on `/`), the database seeds:
- **4 Departments**: `REV-MH` (Revenue), `MUNI-MH` (Municipal), `EDU-MH` (Education), `RTI-MH` (RTI Cell)
- **12 Records / 15 Append-Only Leaves** across **3 Witness-Cosigned Checkpoints** (`CP #1` size 5, `CP #2` size 10, `CP #3` size 15)
- **6 Issuer Keys** (4 `ACTIVE`, 1 `RETIRED`, 1 `REVOKED`)
- **3 Independent Witnesses**: `WITNESS-NIC-IN`, `WITNESS-CAG-OBS`, `WITNESS-IITB-LOG`

Demo accounts use passwordless role-switching on `/login` (`POST /v1/auth/login` issues an in-memory Bearer token strictly for prototype walkthroughs):

| Role | Username | Email | Scope |
| --- | --- | --- | --- |
| `SUPER_ADMIN` | `admin.govct` | `admin-demo@govct.in` | All departments & admin actions |
| `DEPARTMENT_OFFICIAL` | `official.revenue` | `tehsildar-demo@rev-mh.in` | `REV-MH` |
| `DEPARTMENT_OFFICIAL` | `official.municipal` | `ward-officer-demo@muni-mh.in` | `MUNI-MH` |
| `DEPARTMENT_OFFICIAL` | `official.education` | `controller-demo@edu-mh.in` | `EDU-MH` |
| `DEPARTMENT_OFFICIAL` | `official.rti` | `pio-demo@rti-mh.in` | `RTI-MH` |
| `WITNESS` | `witness.nic` | `witness-demo@nic-audit.in` | `WITNESS-NIC-IN` |
| `AUDITOR` | `auditor.cag` | `auditor-demo@civic-audit.in` | Live audits & simulations |
| `CITIZEN` | `citizen.public` | `citizen@public.in` | Public read & verify (default unauthenticated access) |

---

## REST API Overview (`/v1`)

| Method & Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /v1/health` | Public | Service health, tree size, latest checkpoint ID |
| `GET /v1/auth/demo-accounts` | Public | List seeded demo accounts |
| `POST /v1/auth/login` | Public | Issue demo Bearer session token by `user_id` or `username` |
| `GET /v1/auth/me` | Bearer | Current session profile |
| `GET /v1/overview` | Public | Dashboard KPIs, integrity status, chart series, activity feed |
| `GET /v1/departments` & `/:deptId` | Public | Department summaries, leaves, keys, verification logs |
| `POST /v1/records/commit` | Official / Admin | Issue (`ISSUED`), correct (`CORRECTED`), or revoke (`REVOKED`) |
| `GET /v1/records/:id/private-payload` | Official / Admin | Protected off-log private payload for official corrections |
| `GET /v1/records/:id/lineage` | Public | Append-only version history |
| `GET /v1/records/:id/verify` | Public | Online / QR cryptographic verification report |
| `GET /v1/records/:id/offline-bundle` | Public | Download `govct-offline-bundle.v1.json` |
| `GET /v1/public-log` | Public | Zero-PII public log leaves (filterable) |
| `GET /v1/merkle/tree` | Public | Merkle tree structure for interactive visualization |
| `GET /v1/checkpoints` & `/latest` | Public | Signed checkpoints |
| `GET /v1/consistency?from=m&to=n` | Public | RFC 6962 consistency proof between tree sizes |
| `GET /v1/witnesses` | Public | Witness directory & co-signature history |
| `POST /v1/witnesses/:witnessId/cosign` | Witness / Admin | Verify and co-sign (or simulate rejection) |
| `GET /v1/audit/status` | Public | Current audit status & alert list |
| `POST /v1/audit/run` | Auditor / Admin | Execute live integrity check |
| `POST /v1/audit/simulate` | Auditor / Admin | Run isolated `TAMPER`, `DELETION`, `REORDER`, or `SPLIT_VIEW` simulation |
| `POST /v1/audit/clear-simulations` | Auditor / Admin | Clear simulation alerts |
| `GET /v1/keys` | Public | Public key registry (never exposes private keys) |
| `POST /v1/keys/:kid/rotate` & `/revoke` | Official / Admin | Rotate or revoke department signing keys |
| `GET /v1/analytics` & `/reports/:type` | Public | Analytics & JSON report exports (`public-log`, `audit`, `checkpoints`, `verifications`, `departments`) |
| `POST /v1/demo/reset` | Public | Reset SQLite database to the clean 15-leaf baseline |

---

## Real vs. Simulated Components & Limitations

- **Real Cryptography**: Deterministic canonical JSON, 128-bit CSPRNG salts, salted SHA-256 commitments, Ed25519 signing/verification, RFC 6962 Merkle roots, inclusion proofs, consistency proofs, Zero-PII leaf validation, QR code generation, and zero-network offline JSON bundle verification are all real and executed via shared TypeScript modules.
- **Simulated / Prototype Components**:
  - **Authentication**: Demo role-switching uses in-memory Bearer sessions without passwords or SSO; restarting the server clears active sessions.
  - **Key Custody**: Demo Ed25519 private keys live in SQLite (or ephemeral browser memory in `/guided-demo`). Production deployments require HSM / KMS custody.
  - **Witness Infrastructure**: All 3 witnesses run locally in the same process/browser sandbox. Production requires independent external organizations operating separate witness nodes.
  - **AI Anomaly Monitoring (Guided Demo Step 11)**: Deterministic client-side Isolation Forest-style scoring over synthetic metadata (not a live Python `scikit-learn` service). AI output is strictly auxiliary for human auditor review and never determines cryptographic validity or proves fraud.
- **Explicit Non-Guarantees**:
  - GovCT provides **tamper evidence**, not proof that pre-commitment facts entered by a rogue officer were truthful.
  - Offline verification proves inclusion against a **trusted historical checkpoint** only; it does not prove current global log consistency or rule out a later `v2` correction or revocation.
  - Cryptographic validity does not automatically adjudicate statutory or administrative legality under Indian law (DPDPA 2023, IT Act 2000, BSA 2023).

---

## Quick Demo Walkthrough

1. Open `http://localhost:3000` and click **Experience Guided Demo** to walk through the complete 12-step `EDU-2026-0491` certificate lifecycle in an isolated sandbox (does not affect live data).
2. Or use the **Guided Hackathon Walkthrough** cards on `/` (`Demo 1` through `Demo 5`) to interact directly with the live SQLite log across issuance, citizen verification, tamper simulation, `v2` land record correction, and offline bundle verification.
3. Click **Reset Demo Data** on `/` at any time to restore the clean 15-leaf, 3-checkpoint `HEALTHY` baseline.
