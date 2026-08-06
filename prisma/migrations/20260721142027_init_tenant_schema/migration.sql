-- CreateEnum
CREATE TYPE "Plan" AS ENUM ('TRIAL', 'STARTER', 'GROWTH', 'ENTERPRISE');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'RECRUITER');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('NEW', 'SHORTLIST', 'INTERVIEW', 'OFFER', 'REJECT');

-- CreateEnum
CREATE TYPE "ProcessingStatus" AS ENUM ('UPLOADED', 'EXTRACTING', 'PARSING', 'SCORING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "orgs" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "plan" "Plan" NOT NULL DEFAULT 'TRIAL',
    "quota_cv_month" INTEGER NOT NULL DEFAULT 50,
    "retention_days" INTEGER NOT NULL DEFAULT 90,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orgs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'RECRUITER',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "workplace" TEXT NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'DRAFT',
    "rubric" JSONB NOT NULL,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidates" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "headline" TEXT NOT NULL,
    "years_experience" INTEGER NOT NULL DEFAULT 0,
    "location" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "experience" JSONB NOT NULL,
    "education" JSONB NOT NULL,
    "certifications" JSONB,
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "profile" JSONB,
    "file_url" TEXT,
    "file_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "candidates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "score_total" INTEGER,
    "score_breakdown" JSONB,
    "red_flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ai_reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "confidence" DOUBLE PRECISION,
    "processing_status" "ProcessingStatus" NOT NULL DEFAULT 'UPLOADED',
    "status" "ApplicationStatus" NOT NULL DEFAULT 'NEW',
    "reviewer_note" TEXT,
    "scored_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scoring_logs" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "model" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "prompt_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "latency_ms" INTEGER NOT NULL,
    "raw_response" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scoring_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_counters" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "month" DATE NOT NULL,
    "cv_processed" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usage_counters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orgs_slug_key" ON "orgs"("slug");

-- CreateIndex
CREATE INDEX "users_org_id_idx" ON "users"("org_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_org_id_email_key" ON "users"("org_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "users_id_org_id_key" ON "users"("id", "org_id");

-- CreateIndex
CREATE INDEX "jobs_org_id_status_idx" ON "jobs"("org_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "jobs_id_org_id_key" ON "jobs"("id", "org_id");

-- CreateIndex
CREATE INDEX "candidates_org_id_name_idx" ON "candidates"("org_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "candidates_org_id_slug_key" ON "candidates"("org_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "candidates_org_id_file_hash_key" ON "candidates"("org_id", "file_hash");

-- CreateIndex
CREATE UNIQUE INDEX "candidates_id_org_id_key" ON "candidates"("id", "org_id");

-- CreateIndex
CREATE INDEX "applications_org_id_status_idx" ON "applications"("org_id", "status");

-- CreateIndex
CREATE INDEX "applications_job_id_score_total_idx" ON "applications"("job_id", "score_total");

-- CreateIndex
CREATE UNIQUE INDEX "applications_job_id_candidate_id_key" ON "applications"("job_id", "candidate_id");

-- CreateIndex
CREATE UNIQUE INDEX "applications_id_org_id_key" ON "applications"("id", "org_id");

-- CreateIndex
CREATE INDEX "scoring_logs_org_id_created_at_idx" ON "scoring_logs"("org_id", "created_at");

-- CreateIndex
CREATE INDEX "scoring_logs_application_id_idx" ON "scoring_logs"("application_id");

-- CreateIndex
CREATE INDEX "usage_counters_org_id_idx" ON "usage_counters"("org_id");

-- CreateIndex
CREATE UNIQUE INDEX "usage_counters_org_id_month_key" ON "usage_counters"("org_id", "month");

-- CreateIndex
CREATE INDEX "audit_logs_org_id_created_at_idx" ON "audit_logs"("org_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_job_id_org_id_fkey" FOREIGN KEY ("job_id", "org_id") REFERENCES "jobs"("id", "org_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_candidate_id_org_id_fkey" FOREIGN KEY ("candidate_id", "org_id") REFERENCES "candidates"("id", "org_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoring_logs" ADD CONSTRAINT "scoring_logs_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoring_logs" ADD CONSTRAINT "scoring_logs_application_id_org_id_fkey" FOREIGN KEY ("application_id", "org_id") REFERENCES "applications"("id", "org_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_counters" ADD CONSTRAINT "usage_counters_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tenant context is transaction-local and must be set by the application
-- before accessing business data through the restricted application role.
CREATE FUNCTION "current_tenant_id"()
RETURNS UUID
LANGUAGE SQL
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_org_id', true), '')::UUID
$$;

REVOKE ALL ON FUNCTION "current_tenant_id"() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "current_tenant_id"() TO "candidai_app";

-- Organizations use their primary key as tenant identity.
ALTER TABLE "orgs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "orgs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "orgs"
  USING ("id" = "current_tenant_id"())
  WITH CHECK ("id" = "current_tenant_id"());

-- Every remaining business table carries org_id and receives the same
-- fail-closed tenant policy for reads and writes.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "users"
  USING ("org_id" = "current_tenant_id"())
  WITH CHECK ("org_id" = "current_tenant_id"());

ALTER TABLE "jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "jobs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "jobs"
  USING ("org_id" = "current_tenant_id"())
  WITH CHECK ("org_id" = "current_tenant_id"());

ALTER TABLE "candidates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "candidates" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "candidates"
  USING ("org_id" = "current_tenant_id"())
  WITH CHECK ("org_id" = "current_tenant_id"());

ALTER TABLE "applications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "applications" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "applications"
  USING ("org_id" = "current_tenant_id"())
  WITH CHECK ("org_id" = "current_tenant_id"());

ALTER TABLE "scoring_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "scoring_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "scoring_logs"
  USING ("org_id" = "current_tenant_id"())
  WITH CHECK ("org_id" = "current_tenant_id"());

ALTER TABLE "usage_counters" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "usage_counters" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "usage_counters"
  USING ("org_id" = "current_tenant_id"())
  WITH CHECK ("org_id" = "current_tenant_id"());

ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "audit_logs"
  USING ("org_id" = "current_tenant_id"())
  WITH CHECK ("org_id" = "current_tenant_id"());

GRANT USAGE ON SCHEMA "public" TO "candidai_app";
GRANT USAGE ON TYPE "Plan", "UserRole", "JobStatus", "ApplicationStatus", "ProcessingStatus" TO "candidai_app";
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "orgs",
  "users",
  "jobs",
  "candidates",
  "applications",
  "scoring_logs",
  "usage_counters",
  "audit_logs"
TO "candidai_app";

ALTER DEFAULT PRIVILEGES FOR ROLE "candidai_admin" IN SCHEMA "public"
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "candidai_app";
