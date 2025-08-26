import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    WEBHOOK_SECRET: z.string().min(5),
  },
  client: {},
  experimental__runtimeEnv: process.env,
});
