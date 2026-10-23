# SchoolPay

SchoolPay is a multi-tenant SaaS school payment and fee management platform engineered for private schools in Ethiopia. It empowers parents to view student fee schedules and settle tuition or transport fees via Ethiopia's primary mobile money providers (Telebirr and CBE Birr). School administrators gain real-time visibility into collections, student ledgers, automated SMS reminders, and comprehensive PDF/Excel financial reports. Super administrators manage school subscriptions, trial conversions, platform analytics, and self-service onboarding.

All operations enforce strict multi-tenant isolation keyed by `school_id` derived directly from authenticated JWT tokens.

---

## Tech Stack

### Backend
- **Framework:** Spring Boot 3.5.x (Java 17 target)
- **Security:** Spring Security 6, JWT (jjwt 0.12.x), HttpOnly Secure cookies, Argon2/BCrypt
- **Database:** PostgreSQL (Supabase) in production; Embedded PostgreSQL 16 binaries (`io.zonky.test`) for unit and integration testing (NO Docker required)
- **Document & Export Generation:** OpenPDF (PDF receipts & financial statements), Apache POI (Excel reports)
- **Integrations:** Telebirr Webhook/API, CBE Birr Webhook/API, Africa's Talking SMS API, Supabase Storage (school branding)
- **Observability:** Spring Boot Actuator, Micrometer custom metrics, Caffeine caching

### Frontend
- **Framework:** React 18 with TypeScript (strict mode, zero `any` types)
- **Bundler:** Vite 8 (Progressive Web App with offline service worker)
- **Styling:** Vanilla CSS & Tailwind CSS, responsive mobile-first UI
- **State Management:** Zustand (auth & session store), TanStack Query v5 (server state caching)
- **Forms & Feedback:** React Hook Form, Sonner toast notification system
- **Visualization:** Recharts (collection trends, fee breakdowns, peak payment analysis)
- **Internationalization:** Multi-language support (English and Amharic) for the parent portal

---

## Prerequisites

- **Java Development Kit (JDK):** Version 17 or higher (tested with Java 17 and Java 25)
- **Node.js:** Node.js 20 LTS or higher (`npm` 10+)
- **PostgreSQL Database:** Supabase PostgreSQL instance (or local PostgreSQL 15+)
- **Docker & Docker Compose:** (Optional, for containerized execution) Docker 24+

---

## Environment Setup

The repository utilizes environment files to manage secrets and connection strings. Templates are provided for all environments:

### 1. Backend Configuration
Copy the backend example file:
```bash
cp backend/.env.example backend/.env
```
Populate `backend/.env` with your values (see `backend/.env.example` for reference):
- `DB_URL`: JDBC PostgreSQL connection string (e.g. Supabase pooler URL)
- `DB_USERNAME`: Database username
- `DB_PASSWORD`: Database password
- `JWT_SECRET`: Cryptographically strong secret (minimum 64 characters)
- `COOKIE_SECURE`: `false` for local HTTP development; `true` for production HTTPS
- `SUPABASE_URL`: Supabase project URL
- `SUPABASE_ANON_KEY`: Supabase anon/public key
- `SUPABASE_SERVICE_KEY`: Supabase service role key

### 2. Frontend Configuration
Copy the frontend environment template:
```bash
cp frontend/.env.example frontend/.env
```
For local development against the backend at port 8080:
```env
VITE_API_BASE_URL=http://localhost:8080/api
```

---

## Running Locally

### Starting the Backend

#### Using PowerShell (Windows):
```powershell
# Set JAVA_HOME if not configured globally
$env:JAVA_HOME = "C:\Program Files\Java\jdk-25.0.2"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"

# Set required environment variables from backend/.env or your environment
cd backend
.\mvnw spring-boot:run
```

#### Using Bash (Linux / macOS):
```bash
cd backend
./mvnw spring-boot:run
```
The REST API will start on `http://localhost:8080`. Health status is available at `GET http://localhost:8080/api/health`.

### Starting the Frontend

```bash
cd frontend
npm install
npm run dev
```
The Vite development server will start on `http://localhost:5173` (or `http://localhost:5174`).

---

## Running with Docker Compose

### Development Stack
Starts backend and frontend containers connected over a shared bridge network (`schoolpay-network`):

```bash
# Copy and configure environment variables
cp .env.docker.example .env.docker

# Start the services
docker-compose --env-file .env.docker up --build
```
- Backend: `http://localhost:8080`
- Frontend: `http://localhost:3000`

### Production Stack
Deploys production containers with strict security configurations, logging rotation, and health monitoring:

```bash
# Configure production secrets
cp scripts/env.production.template .env.production

# Run production compose
docker-compose -f docker-compose.prod.yml --env-file .env.production up -d
```

---

## Database Migrations

Database schema management is handled by **Flyway** (`flyway-core` and `flyway-database-postgresql`). Hibernate automatic DDL generation (`ddl-auto=update` or `create`) is permanently disabled across all environments in favor of versioned, reproducible SQL migrations.

### Migration Files
All migration files reside in `backend/src/main/resources/db/migration/`:
- `V1__baseline_schema.sql`: Full baseline schema matching JPA entities (15 tables: `schools`, `admins`, `parents`, `students`, `fee_types`, `payments`, `subscriptions`, `notifications`, `reminder_logs`, `notification_preferences`, `refresh_tokens`, `login_attempts`, `audit_logs`, `school_registrations`, `import_jobs`).
- `V2__performance_indexes.sql`: 13 production performance and composite tenant indexes (`school_id + month + year` on payments, `school_id + is_active` on students, etc.).
- `V3__constraints_hardening.sql`: Safe data constraints (strictly positive amounts, valid months 1-12, NOT NULL tenant columns).

### Golden Rules for Migrations
1. **Never edit an applied migration**: Once a migration file has been committed and applied to any environment, it is strictly immutable. Never modify its SQL or rename it.
2. **All schema changes go through new migrations**: New schema changes, columns, tables, or index additions must be added as a new sequentially numbered file:
   ```
   V4__short_descriptive_name.sql
   V5__add_new_feature_table.sql
   ```
3. **Always verify migrations locally first**: `SchemaMigrationTest` automatically validates that all migrations execute cleanly against a fresh PostgreSQL 16 database and that Hibernate `validate` passes with zero schema drift.

### Supabase Connection Note
Flyway uses PostgreSQL advisory locks (`pg_locks`) during migration runs. Supabase provides two connection pooler ports:
- **Port 5432 (Session Mode / Direct Connection):** MUST be used for Flyway migrations and Spring Boot database connections.
- **Port 6543 (Transaction Mode):** Does NOT support session-level advisory locks; do NOT use port 6543 for Flyway.

### Baselining Existing Production Database
The existing production Supabase database already contains all tables created by Hibernate during initial setup. Therefore, production must be baselined at version 1 once so that Flyway recognizes existing tables and applies only subsequent migrations (`V2`, `V3`, etc.):
```powershell
cd backend
# 1. Take a Supabase backup first!
# 2. Baseline production database at version 1:
.\mvnw flyway:baseline -Dflyway.baselineVersion=1 -Dflyway.baselineDescription="Initial Hibernate Baseline"
# 3. Apply V2 and V3 migrations:
.\mvnw flyway:migrate
```

---

## Running Tests

### Backend Test Suite
The backend contains 148 automated tests covering unit logic, OWASP Top 10 security compliance, SQL injection prevention, multi-tenant isolation, caching, fail-fast production configuration validation, Flyway schema migrations, and PostgreSQL aggregation queries.

Tests run against real PostgreSQL 16 binaries via **Embedded PostgreSQL** (`io.zonky.test:embedded-postgres`):
- **NO Docker required:** Embedded PostgreSQL runs directly as a normal non-admin Windows/Linux process.
- **First-run binary caching:** On the first run, the PostgreSQL 16 binaries are automatically downloaded and cached in the user's home directory. Subsequent test runs start instantly.
- **Fast execution:** A single embedded PostgreSQL process is reused across test classes.

Run the test suite:
```powershell
cd backend
.\mvnw test
```

### Frontend Type-Checking and Build Validation
Validate TypeScript types in strict mode and test the production PWA bundle build:

```bash
cd frontend
npm run build
```

---

## Repository Structure

```
SchoolPay/
├── backend/                      # Spring Boot 3 REST API (Java 17)
│   ├── src/main/java/com/schoolpay/
│   │   ├── config/              # Security, CORS, JWT, rate limiting, and fail-fast validation
│   │   ├── controller/          # Public, Admin, Super Admin, and Parent endpoints
│   │   ├── dto/                 # Request and response transfer objects
│   │   ├── exception/           # Global exception handlers and domain exceptions
│   │   ├── model/               # JPA entities with multi-tenant partitioning
│   │   ├── repository/          # Parameterized data access repositories
│   │   ├── service/             # Core business logic, payments, reports, and imports
│   │   └── util/                # PDF builder, Excel generator, sanitizer, and diff tracker
│   ├── src/main/resources/db/migration/ # Flyway versioned database migrations (V1, V2, V3)
│   └── src/test/                # 148 unit and integration tests (Embedded PostgreSQL 16, NO Docker)
├── frontend/                     # React 18 + Vite PWA (TypeScript)
│   ├── src/api/                 # Strongly-typed Axios API clients and query hooks
│   ├── src/components/          # UI components, layout structures, and common design tokens
│   ├── src/i18n/                # Localization engine supporting English and Amharic
│   ├── src/pages/               # Super Admin, School Admin, and Parent portal views
│   ├── src/store/               # Zustand authentication and session store
│   └── src/utils/               # Download helpers, formatters, and toast dispatchers
├── docs/                         # Deployment guidelines, CI/CD specs, and security checklists
├── scripts/                      # Deployment automation, database backup, and monitoring scripts
├── docker-compose.yml            # Local development Docker compose orchestration
├── docker-compose.prod.yml       # Production Docker compose orchestration
├── AGENT_MEMORY.md               # Continuous project state and architecture guidelines
└── README.md                     # Project overview and run guide
```
