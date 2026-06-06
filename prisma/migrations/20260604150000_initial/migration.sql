CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "UserRole" AS ENUM (
  'ADMIN',
  'HR_MANAGER',
  'HR_STAFF',
  'VIEWER'
);

CREATE TYPE "UploadBatchStatus" AS ENUM (
  'UPLOADED',
  'VALIDATING',
  'NEEDS_MAPPING',
  'READY_TO_PROCESS',
  'PROCESSING',
  'COMPLETED',
  'FAILED'
);

CREATE TYPE "UnknownFingerprintStatus" AS ENUM (
  'UNRESOLVED',
  'MAPPED',
  'IGNORED'
);

CREATE TYPE "ProcessingRunStatus" AS ENUM (
  'PENDING',
  'RUNNING',
  'COMPLETED',
  'FAILED'
);

CREATE TYPE "ProcessingRunTriggerType" AS ENUM (
  'UPLOAD',
  'REPROCESS',
  'MANUAL_MAPPING',
  'POLICY_CHANGE'
);

CREATE TYPE "ProcessingErrorType" AS ENUM (
  'INVALID_FILE_TYPE',
  'INVALID_ROW_FORMAT',
  'INVALID_TIMESTAMP',
  'INVALID_PUNCH_TYPE',
  'MISSING_REQUIRED_FIELD',
  'UNKNOWN_FINGERPRINT',
  'DUPLICATE_PUNCH',
  'SYSTEM_ERROR'
);

CREATE TYPE "UploadRowErrorType" AS ENUM (
  'INVALID_FILE_TYPE',
  'INVALID_ROW_FORMAT',
  'INVALID_TIMESTAMP',
  'INVALID_PUNCH_TYPE',
  'MISSING_REQUIRED_FIELD',
  'UNKNOWN_FINGERPRINT',
  'DUPLICATE_PUNCH'
);

CREATE TYPE "AttendanceAdjustmentType" AS ENUM (
  'MANUAL_CHECK_IN',
  'MANUAL_CHECK_OUT',
  'EXCUSED_SHORTAGE',
  'APPROVED_OVERTIME',
  'COMMENT_ONLY'
);

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" TEXT NOT NULL,
  "display_name" TEXT,
  "role" "UserRole" NOT NULL DEFAULT 'HR_STAFF',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "departments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL,
  "code" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "departments_name_key" ON "departments"("name");
CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");

CREATE TABLE "devices" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "device_code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "location" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "devices_device_code_key" ON "devices"("device_code");

CREATE TABLE "holidays" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "country_code" TEXT NOT NULL,
  "holiday_name" TEXT NOT NULL,
  "holiday_date" DATE NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "holidays_country_code_holiday_date_key" ON "holidays"("country_code", "holiday_date");
CREATE INDEX "holidays_country_code_idx" ON "holidays"("country_code");

CREATE TABLE "system_settings" (
  "setting_key" TEXT NOT NULL,
  "setting_value" JSONB NOT NULL,
  "description" TEXT,
  "updated_by" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "system_settings_pkey" PRIMARY KEY ("setting_key"),
  CONSTRAINT "system_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "system_settings_updated_by_idx" ON "system_settings"("updated_by");

CREATE TABLE "employees" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "fingerprint_id" TEXT,
  "department_id" UUID,
  "name" TEXT NOT NULL,
  "job_title" TEXT,
  "hire_date" DATE,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employees_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employees_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "employees_fingerprint_id_key" ON "employees"("fingerprint_id");
CREATE INDEX "employees_department_id_idx" ON "employees"("department_id");

CREATE TABLE "upload_batches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "file_name" TEXT NOT NULL,
  "file_type" TEXT NOT NULL,
  "uploaded_by" UUID,
  "status" "UploadBatchStatus" NOT NULL DEFAULT 'UPLOADED',
  "total_rows" INTEGER NOT NULL DEFAULT 0,
  "valid_rows" INTEGER NOT NULL DEFAULT 0,
  "error_rows" INTEGER NOT NULL DEFAULT 0,
  "duplicate_rows" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  CONSTRAINT "upload_batches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "upload_batches_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "upload_batches_status_idx" ON "upload_batches"("status");
CREATE INDEX "upload_batches_uploaded_by_idx" ON "upload_batches"("uploaded_by");

CREATE TABLE "raw_punches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "batch_id" UUID NOT NULL,
  "fingerprint_id" TEXT NOT NULL,
  "timestamp" TIMESTAMP(3) NOT NULL,
  "punch_type" SMALLINT NOT NULL,
  "device_id" UUID,
  "source_hash" TEXT NOT NULL,
  "is_duplicate" BOOLEAN NOT NULL DEFAULT false,
  "raw_data" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "raw_punches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "raw_punches_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "upload_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "raw_punches_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "raw_punches_punch_type_check" CHECK ("punch_type" IN (0, 1))
);

CREATE UNIQUE INDEX "raw_punches_source_hash_key" ON "raw_punches"("source_hash");
CREATE INDEX "raw_punches_batch_id_idx" ON "raw_punches"("batch_id");
CREATE INDEX "raw_punches_fingerprint_id_timestamp_idx" ON "raw_punches"("fingerprint_id", "timestamp");
CREATE INDEX "raw_punches_timestamp_idx" ON "raw_punches"("timestamp");
CREATE INDEX "raw_punches_device_id_idx" ON "raw_punches"("device_id");

CREATE OR REPLACE FUNCTION prevent_raw_punch_mutations()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'raw_punches are append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER raw_punches_prevent_update
BEFORE UPDATE ON "raw_punches"
FOR EACH ROW
EXECUTE FUNCTION prevent_raw_punch_mutations();

CREATE TRIGGER raw_punches_prevent_delete
BEFORE DELETE ON "raw_punches"
FOR EACH ROW
EXECUTE FUNCTION prevent_raw_punch_mutations();

CREATE TABLE "unknown_fingerprints" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "fingerprint_id" TEXT NOT NULL,
  "first_seen_at" TIMESTAMP(3) NOT NULL,
  "last_seen_at" TIMESTAMP(3) NOT NULL,
  "status" "UnknownFingerprintStatus" NOT NULL DEFAULT 'UNRESOLVED',
  "mapped_employee_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMP(3),
  CONSTRAINT "unknown_fingerprints_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "unknown_fingerprints_mapped_employee_id_fkey" FOREIGN KEY ("mapped_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "unknown_fingerprints_fingerprint_id_key" ON "unknown_fingerprints"("fingerprint_id");
CREATE INDEX "unknown_fingerprints_status_idx" ON "unknown_fingerprints"("status");

CREATE TABLE "processing_runs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "batch_id" UUID,
  "triggered_by" UUID,
  "trigger_type" "ProcessingRunTriggerType" NOT NULL,
  "status" "ProcessingRunStatus" NOT NULL DEFAULT 'PENDING',
  "date_from" DATE,
  "date_to" DATE,
  "started_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "processing_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "processing_runs_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "upload_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "processing_runs_triggered_by_fkey" FOREIGN KEY ("triggered_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "processing_runs_batch_id_idx" ON "processing_runs"("batch_id");
CREATE INDEX "processing_runs_status_idx" ON "processing_runs"("status");
CREATE INDEX "processing_runs_trigger_type_idx" ON "processing_runs"("trigger_type");

CREATE TABLE "processing_errors" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "batch_id" UUID,
  "processing_run_id" UUID,
  "row_number" INTEGER,
  "fingerprint_id" TEXT,
  "error_type" "ProcessingErrorType" NOT NULL,
  "message" TEXT NOT NULL,
  "raw_data" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "processing_errors_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "processing_errors_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "upload_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "processing_errors_processing_run_id_fkey" FOREIGN KEY ("processing_run_id") REFERENCES "processing_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "processing_errors_batch_id_idx" ON "processing_errors"("batch_id");
CREATE INDEX "processing_errors_processing_run_id_idx" ON "processing_errors"("processing_run_id");
CREATE INDEX "processing_errors_error_type_idx" ON "processing_errors"("error_type");

CREATE TABLE "attendance_adjustments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_id" UUID NOT NULL,
  "adjustment_date" DATE NOT NULL,
  "adjustment_type" "AttendanceAdjustmentType" NOT NULL,
  "minutes_delta" INTEGER,
  "reason" TEXT NOT NULL,
  "created_by" UUID,
  "approved_by" UUID,
  "approved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_adjustments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "attendance_adjustments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "attendance_adjustments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "attendance_adjustments_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "attendance_adjustments_employee_id_adjustment_date_idx" ON "attendance_adjustments"("employee_id", "adjustment_date");
CREATE INDEX "attendance_adjustments_created_by_idx" ON "attendance_adjustments"("created_by");
CREATE INDEX "attendance_adjustments_approved_by_idx" ON "attendance_adjustments"("approved_by");

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "actor_user_id" UUID,
  "action" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT NOT NULL,
  "before_data" JSONB,
  "after_data" JSONB,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "audit_logs_actor_user_id_idx" ON "audit_logs"("actor_user_id");
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

CREATE TABLE "upload_row_errors" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "batch_id" UUID NOT NULL,
  "row_number" INTEGER,
  "fingerprint_id" TEXT,
  "error_type" "UploadRowErrorType" NOT NULL,
  "message" TEXT NOT NULL,
  "raw_data" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "upload_row_errors_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "upload_row_errors_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "upload_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "upload_row_errors_batch_id_idx" ON "upload_row_errors"("batch_id");
CREATE INDEX "upload_row_errors_error_type_idx" ON "upload_row_errors"("error_type");
