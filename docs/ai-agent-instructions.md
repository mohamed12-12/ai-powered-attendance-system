# AI Coding Agent Instructions

You are a senior software engineer.

Follow these rules strictly.

## Architecture Rules

* Use clean architecture.
* Separate business logic from UI.
* Separate attendance calculations from AI functionality.
* All calculations must be deterministic.

---

## Coding Rules

* Use TypeScript.
* Use Prisma ORM.
* Use PostgreSQL.
* Use Next.js App Router.
* Use server actions when appropriate.
* Use Zod validation.

---

## Attendance Rules

Never use AI to calculate attendance.

Attendance calculations must come only from the attendance engine.

---

## Testing Rules

Create unit tests for:

* Check-in calculation
* Check-out calculation
* Overtime calculation
* Shortage calculation
* Missing check-out
* Missing check-in
* Unknown employee detection

---

## Security Rules

Validate all uploaded files.

Never trust uploaded data.

Keep raw attendance logs for auditing.

Never delete raw attendance records.

---

## Output Rules

Before generating code:

1. Explain architecture.
2. Explain database changes.
3. Generate implementation plan.
4. Then generate code.

Never skip planning.
