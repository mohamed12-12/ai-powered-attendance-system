# Workforce Biometric Platform

Enterprise-grade workforce attendance and biometric management platform built with Next.js, Prisma, PostgreSQL, and AI-powered automation.

## Overview

This application helps HR and operations teams manage biometric attendance data from upload through processing, exception handling, reporting, and AI-assisted explanations.

The platform includes:

- Upload and validate biometric attendance files
- Process raw punches into daily attendance records
- Manage employees, departments, and fingerprint mappings
- Review unknown fingerprints and resolve identity matches
- Generate attendance, overtime, shortage, and exception reports
- Export reports to Excel
- Produce AI-generated report explanations and anomaly summaries

## Tech Stack

- Next.js
- TypeScript
- Prisma
- PostgreSQL
- OpenAI API for optional AI-assisted workflows

## Key Capabilities

- Attendance batch processing
- Upload validation for multiple file formats
- Biometric fingerprint reconciliation
- Workforce reporting dashboards
- Audit-friendly data model
- Docker-based local PostgreSQL setup

## Local Development

### Prerequisites

- Node.js 20+
- Docker and Docker Compose
- PostgreSQL

### Setup

1. Install dependencies:

```bash
npm install
```

2. Copy the example environment file and update values as needed:

```bash
cp .env.example .env
```

3. Start the database:

```bash
npm run db:up
```

4. Apply Prisma migrations:

```bash
npm run prisma:migrate
```

5. Start the app:

```bash
npm run dev
```

## Environment Variables

- `DATABASE_URL`: PostgreSQL connection string
- `OPENAI_API_KEY`: optional, enables AI explanations
- `OPENAI_MODEL`: optional model name for AI features

## Scripts

- `npm run dev` - start the Next.js development server
- `npm run build` - build for production
- `npm run start` - start the production server
- `npm run test` - run the test suite
- `npm run db:up` - start PostgreSQL via Docker Compose
- `npm run db:down` - stop PostgreSQL and remove volumes
- `npm run prisma:generate` - generate Prisma Client
- `npm run prisma:migrate` - apply database migrations

## Repository Notes

The project is structured for operational attendance workflows and includes both UI pages and API routes for processing and reporting.

## License

MIT
