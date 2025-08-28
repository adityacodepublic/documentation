import { env } from "../env";
import { octokit } from "./octo";
import { tryCatch } from "./try-catch";

async function start(isDev: boolean) {
  // check webhook setup or not
  const payloadUrl = isDev
    ? env.DEV_WEBHOOK_PAYLOAD_URL
    : env.PROD_WEBHOOK_PAYLOAD_URL ??
      (process.env.VERCEL_URL &&
        `https://${process.env.VERCEL_URL}/api/webhook`);

  if (!payloadUrl) {
    console.warn(
      `Warning: ${
        isDev ? "DEV_WEBHOOK_PAYLOAD_URL" : "PROD_WEBHOOK_PAYLOAD_URL"
      } is not set. Webhook events will not be received.`
    );
    return;
  }

  const { data, error } = await tryCatch(
    octokit.rest.orgs.createWebhook({
      org: env.GITHUB_ORG_NAME,
      name: "web",
      active: true,
      events: ["push", "repository"],
      config: {
        url: payloadUrl,
        secret: env.WEBHOOK_SECRET,
        content_type: "json",
        insecure_ssl: "0",
      },
    })
  );

  if (error) {
    if (
      (error as any)?.status === 422 ||
      (error as any)?.message?.includes("Webhook already exists")
    ) {
      console.log("[ ✓ ] Webhook exists.");
      return;
    }

    console.error("[ ❌ ] Failed to create webhook", error.message);
    return;
  }
}

export function setWebhook() {
  // Next.js performs multiple iteration on the `next.config.js` file
  // the first time contains the original arguments of `next dev`
  // we only execute on the first iteration
  // ref: https://github.com/fuma-nama/fumadocs/blob/dev/packages/mdx/src/next/create.ts#L55
  // ref: https://github.com/fuma-nama/fumadocs/blob/dev/packages/mdx/src/map/index.ts#L13

  const isDev = process.argv.includes("dev");
  const isBuild = process.argv.includes("build");

  if ((isDev || isBuild) && process.env._FUMADOCS_GITHUB_CMS !== "1") {
    process.env._FUMADOCS_GITHUB_CMS = "1";

    void start(isDev);
  }
}
