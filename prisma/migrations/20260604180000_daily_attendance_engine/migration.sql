CREATE TYPE "DailyAttendanceStatus" AS ENUM (
  'MISSING_CHECK_IN',
  'MISSING_CHECK_OUT',
  'SHORTAGE',
  'COMPLETE',
  'OVERTIME',
  'WEEKEND',
  'HOLIDAY',
  'NOT_PROCESSED'
);

CREATE TABLE "daily_attendance" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_id" UUID NOT NULL,
  "batch_id" UUID,
  "processing_run_id" UUID,
  "attendance_date" DATE NOT NULL,
  "check_in" TIMESTAMP(3),
  "check_out" TIMESTAMP(3),
  "worked_minutes" INTEGER NOT NULL DEFAULT 0,
  "required_minutes" INTEGER NOT NULL DEFAULT 480,
  "shortage_minutes" INTEGER NOT NULL DEFAULT 0,
  "overtime_minutes" INTEGER NOT NULL DEFAULT 0,
  "status" "DailyAttendanceStatus" NOT NULL DEFAULT 'NOT_PROCESSED',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "daily_attendance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "daily_attendance_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "daily_attendance_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "upload_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "daily_attendance_processing_run_id_fkey" FOREIGN KEY ("processing_run_id") REFERENCES "processing_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "daily_attendance_employee_id_attendance_date_key" ON "daily_attendance"("employee_id", "attendance_date");
CREATE INDEX "daily_attendance_batch_id_idx" ON "daily_attendance"("batch_id");
CREATE INDEX "daily_attendance_processing_run_id_idx" ON "daily_attendance"("processing_run_id");
CREATE INDEX "daily_attendance_attendance_date_idx" ON "daily_attendance"("attendance_date");
