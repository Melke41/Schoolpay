# SchoolPay

SchoolPay is a multi-tenant school payment management system built for private schools
in Ethiopia. It lets parents pay tuition and bus fees through local payment gateways
(Telebirr and CBE Birr), while giving school administrators a dashboard to manage
students, fees, and payment records. The platform is tenant-isolated by `school_id`, so
multiple schools run on a single deployment without their data ever mixing.

## Tech Stack

- **Backend:** Spring Boot 3 (Java 17) REST API
- **Frontend:** React + Vite (PWA)
- **Database:** MySQL
- **Styling:** Tailwind CSS
- **Auth:** JWT (jjwt)
- **State/Data:** Zustand, TanStack Query

## Setup

> TODO: prerequisites (JDK 17, Node, MySQL), database creation, and `.env` configuration.

Each project reads configuration from a local `.env` file. Copy the provided examples and
fill in real values:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

## Running Backend

> TODO: document running the API.

```bash
cd backend
./mvnw spring-boot:run
```

## Running Frontend

> TODO: document running the web app.

```bash
cd frontend
npm install
npm run dev
```

## Project Structure

```
schoolpay/
├── backend/    # Spring Boot REST API
├── frontend/   # React + Vite PWA
├── docs/       # Architecture notes
├── .gitignore
└── README.md
```
