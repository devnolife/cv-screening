import { Queue } from "bullmq";

export const CV_EXTRACT_QUEUE = "candidai-cv-extract";

export type CvExtractJob = {
  uploadId: string;
  orgId: string;
};

export function redisConnection() {
  const url = process.env.REDIS_URL;

  if (!url) {
    throw new Error("REDIS_URL is required for queue processing.");
  }

  const parsed = new URL(url);

  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    db: parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : 0,
  };
}

const globalForQueue = globalThis as typeof globalThis & {
  candidAiCvQueue?: Queue<CvExtractJob>;
};

export function cvExtractQueue() {
  if (!globalForQueue.candidAiCvQueue) {
    globalForQueue.candidAiCvQueue = new Queue<CvExtractJob>(CV_EXTRACT_QUEUE, {
      connection: redisConnection(),
      prefix: "bull",
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 3_000 },
        removeOnComplete: 500,
        removeOnFail: 1_000,
      },
    });
  }

  return globalForQueue.candidAiCvQueue;
}
