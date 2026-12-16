# FarmersData

Full-stack project structure using **React + Vite (TypeScript)** on the frontend, **Node.js + Express (TypeScript)** on the backend, and **MongoDB (Mongoose)**.

## Project Structure

```text
FarmersData/
├── backend/                # Express + TypeScript + Mongoose API
│   └── src/
│       ├── config/         # Environment & MongoDB connection
│       ├── controllers/    # HTTP request handlers
│       ├── middleware/     # Error handling & request validation
│       ├── models/         # Mongoose schemas & models
│       ├── routes/         # Express route definitions
│       ├── services/       # Business logic & DB queries
│       └── types/          # Shared backend TypeScript types
├── frontend/               # React + Vite + TypeScript client
│   └── src/
│       ├── api/            # Typed API client & endpoints
│       ├── components/     # Reusable UI components
│       ├── hooks/          # Custom React hooks
│       ├── pages/          # Page-level views
│       └── types/          # Frontend TypeScript types
├── docker-compose.yml      # Local MongoDB container
└── package.json            # Root orchestration scripts
```

## Getting Started

1. **Install dependencies** (from the root directory):
   ```bash
   npm run install:all
   ```

2. **Configure environment variables**:
   - Copy `backend/.env.example` to `backend/.env`
   - Copy `frontend/.env.example` to `frontend/.env`

3. **Start MongoDB** (or point `MONGODB_URI` in `backend/.env` to an existing MongoDB / Atlas cluster):
   ```bash
   docker compose up -d
   ```

4. **Run development servers** (backend on `http://localhost:5000`, frontend on `http://localhost:5173`):
   ```bash
   npm run dev
   ```

## Available Scripts

- `npm run dev` — Start both backend and frontend in watch mode
- `npm run dev:backend` — Start only the backend dev server
- `npm run dev:frontend` — Start only the frontend dev server
- `npm run typecheck` — Type-check both backend and frontend
- `npm run build` — Build both backend and frontend for production

## Admin Access

Set a random `JWT_SECRET` of at least 32 characters in `backend/.env`, then run `npm run seed:admin` once to create the initial Super Admin if it does not already exist. The initial account is required to change its password immediately after sign-in. Session JWTs are held in an HttpOnly, SameSite cookie; logout invalidates the session, and password changes rotate the current session while invalidating older sessions.

The seeded account signs in at `/login` with `admin@gmail.com` and the initial password `admin@123`. Change that password immediately. The seed script does not reset an existing account's password.

## Environment Variables

Backend configuration is documented in `backend/.env.example`: `NODE_ENV`, `PORT`, `MONGODB_URI`, `CORS_ORIGIN`, `JWT_SECRET`, `JWT_EXPIRES_IN`, and `FARMER_DATA_ACCESS_TOKEN`. Generate unique random secrets for `JWT_SECRET` and `FARMER_DATA_ACCESS_TOKEN`. Frontend API configuration is in `frontend/.env.example` as `VITE_API_BASE_URL`.

To send WhatsApp registration confirmations through n8n, configure `N8N_FARMER_WEBHOOK_URL` and `N8N_WEBHOOK_SECRET` in `backend/.env`. Import and configure [`n8n/farmer-registration.workflow.json`](n8n/farmer-registration.workflow.json) using the steps in [`n8n/README.md`](n8n/README.md). The selected registration language is persisted and passed to n8n. The WhatsApp number is optional; when omitted, registration proceeds and the notification status is recorded as `skipped`. Other notification status and attempt details are stored on each farmer and shown in the admin farmer directory. Registration remains successful if n8n is unavailable; failed notifications can be retried by an admin.

## API Overview

- Public: `POST /api/farmers/register`, `GET /api/farmers/check-duplicate`, `POST /api/auth/login`.
- Authenticated: `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password`.
- Admin: `GET /api/dashboard/stats`, `GET/POST /api/users`, `GET/PUT/PATCH/DELETE /api/users/:id`.
- Farmer profile and legacy mutation endpoints require the configured `FARMER_DATA_ACCESS_TOKEN`; farmer listing requires an admin session.
