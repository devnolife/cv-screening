-- CreateEnum
CREATE TYPE "EnrichmentStatus" AS ENUM ('PENDING', 'SEARCHING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "candidate_enrichments" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "candidate_id" UUID NOT NULL,
    "status" "EnrichmentStatus" NOT NULL DEFAULT 'PENDING',
    "provider" TEXT,
    "query" TEXT,
    "links" JSONB NOT NULL DEFAULT '[]',
    "error" TEXT,
    "searched_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "candidate_enrichments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "candidate_enrichments_org_id_status_idx" ON "candidate_enrichments"("org_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_enrichments_candidate_id_org_id_key" ON "candidate_enrichments"("candidate_id", "org_id");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_enrichments_id_org_id_key" ON "candidate_enrichments"("id", "org_id");

-- AddForeignKey
ALTER TABLE "candidate_enrichments" ADD CONSTRAINT "candidate_enrichments_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_enrichments" ADD CONSTRAINT "candidate_enrichments_candidate_id_org_id_fkey" FOREIGN KEY ("candidate_id", "org_id") REFERENCES "candidates"("id", "org_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row level security: tenant isolation (same pattern as all business tables)
ALTER TABLE "candidate_enrichments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "candidate_enrichments" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "candidate_enrichments"
  USING (org_id = current_tenant_id())
  WITH CHECK (org_id = current_tenant_id());
