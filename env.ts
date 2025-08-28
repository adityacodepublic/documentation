import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    WEBHOOK_SECRET: z.string().min(6),
    GITHUB_AUTH_TOKEN: z.string().min(15),
    GITHUB_ORG_NAME: z.string().min(1),
    DEV_WEBHOOK_PAYLOAD_URL: z.url().optional(),
    PROD_WEBHOOK_PAYLOAD_URL: z.url().optional(),
  },
  client: {},
  experimental__runtimeEnv: process.env,
});
