# Kathir Rib Cutting Ledger — Technical Documentation & Project Overview

Welcome to the technical overview for **Kathir Rib Cutting Ledger**, an offline-first, high-efficiency Progressive Web Application (PWA) tailored for textile rib-cutting units, fabric roll ledger management, worker attendance tracking, and cash collection auditing.

---

## 1. Tech Stack

| Layer | Technology / Library | Purpose & Details |
| :--- | :--- | :--- |
| **Frontend Framework** | **React 19** + **TypeScript 5.8** | Component-driven UI build with full strict typing. |
| **Build Tooling** | **Vite 6** + **esbuild** | Fast dev server HMR + bundled CommonJS server compilation for production container execution. |
| **Styling & Motion** | **Tailwind CSS v4** + **Lucide React** + **Motion (Framer Motion v12)** | Utility-first styling, smooth layout transitions, dark/light themes, and expressive UI icons. |
| **Charts & Data Visualization** | **Recharts 3.9** | Responsive income vs. expense analytics, customer ledger bar charts, and roll weight distributions. |
| **Backend & API Layer** | **Express.js 4.21** on Node.js (Port 3000) | Full-stack server routing API endpoints for cloud sync, local disk backup, and AI OCR processing. |
| **AI / Machine Learning** | **@google/genai 2.4** (`gemini-3.6-flash`) | Server-side vision pipeline to extract weights, roll sizes, and fabric types from handwritten shop ledger sheet photos. |
| **Database & Persistence** | **PostgreSQL** (`pg` Pool) + Local JSON File Fallback | Dual-tier storage system: PostgreSQL cloud storage (e.g., Supabase / Neon) with fallback to local JSON disk storage and browser `localStorage`. |
| **PWA & Offline System** | **Service Worker** (`sw.js`) + **Web App Manifest** | Full offline app-shell caching, background revalidation, standalone display support, and install prompts. |

---

## 2. Architecture Overview

### High-Level Data Flow

```
[ User Interaction / Mobile PWA ]
              │
              ├──► 1. Instant React State Update + LocalStorage Persistence (0ms Latency)
              │
              ├──► 2. Express Server API (/api/sync/push)
              │           │
              │           ├──► PostgreSQL Cloud Database (JSONB Merge Engine)
              │           └──► Ephemeral /data/{room}.json Disk Backup
              │
              └──► 3. AI Handwritten Sheet Reader (/api/extract-handwritten)
                          │
                          └──► Server-Side @google/genai (Gemini 3.6 Flash Vision)
```

### Key Architectural Concepts

1. **Offline-First Reactive Engine**: The frontend boots instantly by reading from browser `localStorage`. All user actions (creating customers, adding transactions, updating attendance, recording expenses) immediately mutate the in-memory React state and save to `localStorage` before initiating async cloud synchronization.
2. **Collision-Free Timestamp Resolution**: Synchronizations to `/api/sync/push` send timestamped entity arrays (`customers`, `transactions`, `expenses`, `attendance`, `wagePayments`, `userAccounts`, `auditLogs`). The Express server merges incoming data with database records using timestamp comparison (`updatedAt` / `createdAt`). Deleted entities are tracked via a `deletedIds` tombstone array to prevent resurrected records across devices.
3. **Server-Side AI Vision Proxy**: Requests to read handwritten ledger sheets send base64 image data to the `/api/extract-handwritten` server endpoint. The backend handles `@google/genai` model initialization securely using `GEMINI_API_KEY` environment variables, keeping API keys hidden from the browser.

---

## 3. File & Folder Structure

```
├── .env.example                     # Environment variable template
├── index.html                       # HTML entry point with PWA meta tags & viewport settings
├── metadata.json                    # Applet name, permissions, and major capability flags
├── package.json                     # NPM dependency declarations & build scripts
├── server.ts                        # Full-stack Express server (Sync API, PostgreSQL & Gemini proxy)
├── tsconfig.json                    # TypeScript compiler configuration
├── vite.config.ts                   # Vite bundler & Tailwind CSS plugin settings
├── public/
│   ├── icon-192.png                 # PWA icon (192x192 maskable)
│   ├── icon-512.png                 # PWA icon (512x512 maskable)
│   ├── manifest.json                # Web App Manifest specification
│   └── sw.js                        # Service worker with offline caching strategies
├── data/                            # Local JSON backup storage directory (auto-created)
└── src/
    ├── main.tsx                     # React application root entry point with ErrorBoundary wrapper
    ├── App.tsx                      # Primary container component, state machine & main navigation
    ├── data.ts                      # Sample data generators & initial defaults
    ├── index.css                    # Tailwind CSS imports & custom global scrollbar styles
    ├── types.ts                     # Shared TypeScript interfaces, types, and enums
    └── components/                  # Modular component library
        ├── ActiveSessionsGuard.tsx  # Multi-device active session tracker & revocation overlay
        ├── AdvancedBatchEntryPage.tsx# High-speed roll weight entry page & bluetooth scale interface
        ├── AttendanceTab.tsx        # Worker attendance logger, daily wage calculator & payout ledger
        ├── BulkClientEditModal.tsx  # Mass customer price/category update tool
        ├── CashDeskTab.tsx          # Real-time register cash flow, daily totals, & petty expenses
        ├── CustomDatePicker.tsx     # Mobile-optimized custom date selection modal
        ├── CustomerHistory.tsx      # Deep transaction timeline & balance audit for a specific client
        ├── EditTransactionModal.tsx # Full transaction editor & weight roll modifier
        ├── ErrorBoundary.tsx        # Fallback UI error boundary with cache reset capability
        ├── NewCustomerModal.tsx     # Add/edit customer details, phone, and negotiated special rates
        ├── OutdatedLinkModal.tsx    # Version enforcement overlay protecting shared URLs
        ├── PaymentModal.tsx         # Payment recording modal with receipt generation
        ├── PrintPreviewModal.tsx    # Printable bill / receipt renderer for thermal bluetooth printers
        ├── QuickConfirmModal.tsx    # Lightweight modal confirmation dialogs
        ├── RateSuggestionsModal.tsx # Historical fabric rate suggestions & special pricing popup
        ├── RatesConfigModal.tsx     # System fabric rate adjustment panel
        ├── StatementModal.tsx       # WhatsApp statement formatting & sharing window
        ├── SyncDashboardModal.tsx   # Manual cloud sync room code manager & online status monitor
        ├── SystemHubTab.tsx         # Master admin dashboard, user roles, security, & backup portal
        ├── UserLoginModal.tsx       # Operator/Owner PIN passcode login dialog
        └── WhatsAppShareModal.tsx   # Direct WhatsApp invoice message sender with template preview
```

---

## 4. Authentication & Security

1. **User Role System**:
   - **Owner**: Granted complete administrative access, including system settings, rate adjustments, user passcode creation, audit log wiping, and room backup exports.
   - **Operator / Accountant**: Standard operational access for logging roll entries, adding expenses, recording attendance, and viewing statements.
2. **Device Approval & Link Protection (`OutdatedLinkModal`)**:
   - Outdated shared URLs or unauthorized browsers are locked behind an administrative PIN prompt until approved.
   - Approved devices save a `kathir_device_link_approved` flag in local storage and bypass lock screens automatically.
3. **Active Session Guard (`ActiveSessionsGuard`)**:
   - Tracks active logged-in device browser IDs. Owners can remotely revoke device sessions from the System Hub tab.
4. **Secret Management**:
   - `GEMINI_API_KEY`: Secrets are configured via environment variables injected by Cloud Run / AI Studio Settings. Never exposed in browser JavaScript bundles.
   - `DATABASE_URL`: Connection string for PostgreSQL cloud storage stored in server environment variables.
5. **Database Security & SSL**:
   - Server-side PostgreSQL client initializes with `ssl: { rejectUnauthorized: false }` to securely connect with cloud database providers like Supabase or Neon.

---

## 5. Backup & Data Sync System

### Multi-Tier Storage Strategy

```
┌────────────────────────────────────────────────────────┐
│ 1. Client Browser LocalStorage                         │
│    - Zero-latency local caching & persistent state    │
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 2. PostgreSQL Cloud Database                           │
│    - Table: `ledgers` (room VARCHAR PRIMARY KEY, data JSONB)
└───────────────────────────┬────────────────────────────┘
                            │
                            ▼
┌────────────────────────────────────────────────────────┐
│ 3. Server Disk Fallback                                │
│    - Local File: `/data/{room_code}.json`              │
└────────────────────────────────────────────────────────┘
```

### Manual & Automated Backups
- **Automated Sync**: Every edit automatically triggers an async background POST to `/api/sync/push`.
- **System Hub Backup Portal**:
  - **Export JSON Snapshot**: Owners can download a complete `.json` file containing all customers, transactions, expenses, rates, and audit logs.
  - **Restore JSON Snapshot**: Owners can upload a snapshot file to completely replace or merge active state across database and memory.

---

## 6. PWA Configuration & Offline Functionality

- **Manifest (`/public/manifest.json`)**:
  - `name`: Kathir Rib Cutting Ledger
  - `display`: `standalone` (removes browser URL bar when added to home screen)
  - `theme_color`: `#4f46e5`
  - `background_color`: `#0f172a`
  - `icons`: Includes `192x192` and `512x512` maskable PNG icons.
- **Service Worker (`/public/sw.js`)**:
  - **Cache Key**: `kathir-ledger-v2`
  - **Precached Assets**: `/`, `/index.html`, `/manifest.json`, `/icon-192.png`, `/icon-512.png`.
  - **Strategy for Navigation**: Network-First, falling back to cached `/index.html` or inline standalone offline HTML card.
  - **Strategy for Assets**: Stale-While-Revalidate for bundled JS, CSS, images, and fonts.
- **PWA Installation Detection**:
  - Detects `(display-mode: standalone)` and `navigator.standalone`.
  - Captures `beforeinstallprompt` event to trigger custom banner install buttons.

---

## 7. Known Limitations & Edge Cases

1. **Concurrent Simultaneous Offline Edits**:
   - If two offline devices modify the *exact same* customer record simultaneously without syncing, the device that syncs last will override field values based on timestamp resolution.
2. **Ephemeral Disk in Standalone Cloud Run Containers**:
   - Without a configured `DATABASE_URL`, server disk storage (`/data/*.json`) is ephemeral and resets upon Cloud Run container restarts. Connecting a PostgreSQL database URL guarantees permanent persistence.
3. **AI Vision Requires Active Connection**:
   - Extracting handwritten ledger sheets via Gemini Flash requires internet connectivity to communicate with the Gemini API endpoint.
4. **Browser LocalStorage Quotas**:
   - Mobile browsers typically impose a 5MB–10MB limit on `localStorage`. While sufficient for thousands of transactions, high-volume image attachments should rely on cloud storage.

---

*Documentation generated for Kathir Rib Cutting Ledger — Production Build.*
