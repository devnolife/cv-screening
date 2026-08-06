import { Queue } from "bullmq";

import { redisConnection } from "@/lib/queue/cv-extract";

export const ENRICH_QUEUE = "candidai-enrich";

export type EnrichJob = {
  candidateId: string;
  orgId: string;
};

const globalForQueue = globalThis as typeof globalThis & {
  candidAiEnrichQueue?: Queue<EnrichJob>;
};

export function enrichQueue() {
  if (!globalForQueue.candidAiEnrichQueue) {
    globalForQueue.candidAiEnrichQueue = new Queue<EnrichJob>(ENRICH_QUEUE, {
      connection: redisConnection(),
      prefix: "bull",
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: 500,
        removeOnFail: 1_000,
      },
    });
  }

  return globalForQueue.candidAiEnrichQueue;
}
