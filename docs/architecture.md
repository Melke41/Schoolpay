# SchoolPay — Architecture Notes

> Phase 0 placeholder. Architecture documentation will grow as the system is built.

## Overview

SchoolPay is a multi-tenant SaaS serving 3 private schools in Ethiopia. Tenants are
isolated by `school_id` at the data layer.

## High-Level Components

- **Backend** — Spring Boot REST API (auth, multi-tenancy, payments, reporting).
- **Frontend** — React + Vite PWA (admin dashboard, parent portal, super-admin).
- **Database** — MySQL, single schema with tenant isolation by `school_id`.
- **Payment gateways** — Telebirr and CBE Birr (integration in a later phase).

## Tenancy Model

- Tenant key: `school_id`.
- Every tenant-scoped entity carries `school_id`.
- Requests are authorized against the authenticated user's tenant.

## TODO

- [ ] Authentication & authorization design (JWT, roles).
- [ ] Multi-tenancy enforcement strategy.
- [ ] Payment gateway integration (Telebirr, CBE Birr).
- [ ] Data model / ER diagram.
