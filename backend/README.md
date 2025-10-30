# Backend (Node.js + Express + MongoDB)

## Setup

1. Install dependencies

```bash
cd backend
npm install
```

2. Create a `.env` file (see example below)

```
PORT=4000
CORS_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/srcd
```

3. Run the server in dev mode

```bash
npm run dev
```

Server runs at http://localhost:4000

## Endpoints

- GET `/api/health` – basic health check
- POST `/api/users` – create a user (investor profile)
- GET `/api/users/:id` – get a user profile by id
- PUT `/api/users/:id` – update a user profile

## Notes
- If `MONGODB_URI` is not set, the server starts but DB operations will return 503. Set up MongoDB locally or use MongoDB Atlas.

