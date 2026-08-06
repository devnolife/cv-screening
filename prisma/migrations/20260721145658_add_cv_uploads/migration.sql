-- CreateTable
CREATE TABLE "cv_uploads" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "application_id" UUID,
    "file_name" TEXT NOT NULL,
    "file_type" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "file_hash" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "status" "ProcessingStatus" NOT NULL DEFAULT 'UPLOADED',
    "extraction_method" TEXT,
    "page_count" INTEGER,
    "ocr_page_count" INTEGER,
    "extracted_chars" INTEGER,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cv_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cv_uploads_org_id_status_idx" ON "cv_uploads"("org_id", "status");

-- CreateIndex
CREATE INDEX "cv_uploads_org_id_created_at_idx" ON "cv_uploads"("org_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "cv_uploads_org_id_job_id_file_hash_key" ON "cv_uploads"("org_id", "job_id", "file_hash");

-- CreateIndex
CREATE UNIQUE INDEX "cv_uploads_id_org_id_key" ON "cv_uploads"("id", "org_id");

-- AddForeignKey
ALTER TABLE "cv_uploads" ADD CONSTRAINT "cv_uploads_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cv_uploads" ADD CONSTRAINT "cv_uploads_job_id_org_id_fkey" FOREIGN KEY ("job_id", "org_id") REFERENCES "jobs"("id", "org_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cv_uploads" ADD CONSTRAINT "cv_uploads_application_id_org_id_fkey" FOREIGN KEY ("application_id", "org_id") REFERENCES "applications"("id", "org_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Same fail-closed tenant policy as every other business table.
ALTER TABLE "cv_uploads" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cv_uploads" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "cv_uploads"
  USING ("org_id" = "current_tenant_id"())
  WITH CHECK ("org_id" = "current_tenant_id"());
