# Local Setup

## Requirements

- Node.js 22+
- Docker Desktop or Docker Engine
- npm

## Environment Variables

Create a `.env` file from `.env.example` and set:

- `DATABASE_URL`: Prisma connection string for the local Postgres container
- `OPENAI_API_KEY`: optional, enables AI explanations on the reports page
- `OPENAI_MODEL`: optional, defaults to `gpt-5.2`

Default local value:

```env
DATABASE_URL="postgresql://fingerprint:fingerprint@localhost:5432/fingerprint?schema=public"
OPENAI_API_KEY=""
OPENAI_MODEL="gpt-5.2"
```

## Start The Database

```bash
npm run db:up
```

## Apply Migrations

```bash
npm run prisma:migrate
```

## Seed Demo Data

```bash
npm run db:seed
```

Seeded records include:

- admin test user
- HR test user
- sample departments
- sample employees
- one reserve employee without a fingerprint for unknown mapping
- sample fingerprint devices
- required daily minutes system setting

## Start The App

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Reset Everything

```bash
npm run db:reset
```

This drops the local Postgres volume, starts a clean container, reapplies migrations, and reseeds the database.
