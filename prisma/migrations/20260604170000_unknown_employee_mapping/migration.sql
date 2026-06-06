CREATE TABLE "employee_fingerprint_mappings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "employee_id" UUID NOT NULL,
  "fingerprint_id" TEXT NOT NULL,
  "unknown_fingerprint_id" UUID,
  "mapped_by" UUID,
  "mapped_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_fingerprint_mappings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_fingerprint_mappings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "employee_fingerprint_mappings_unknown_fingerprint_id_fkey" FOREIGN KEY ("unknown_fingerprint_id") REFERENCES "unknown_fingerprints"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "employee_fingerprint_mappings_mapped_by_fkey" FOREIGN KEY ("mapped_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "employee_fingerprint_mappings_employee_id_key" ON "employee_fingerprint_mappings"("employee_id");
CREATE UNIQUE INDEX "employee_fingerprint_mappings_fingerprint_id_key" ON "employee_fingerprint_mappings"("fingerprint_id");
CREATE UNIQUE INDEX "employee_fingerprint_mappings_unknown_fingerprint_id_key" ON "employee_fingerprint_mappings"("unknown_fingerprint_id");
CREATE INDEX "employee_fingerprint_mappings_mapped_by_idx" ON "employee_fingerprint_mappings"("mapped_by");
