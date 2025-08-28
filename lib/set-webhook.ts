import { env } from "../env";
import { octokit } from "./octo";
import { tryCatch } from "./try-catch";

export const SUBSCRIBED_EVENTS = ["push", "repository"];
export const VERCEL_PAYLOAD_URL = `https://${process.env.VERCEL_URL}/api/webhook`;

async function start(isDev: boolean) {
  // check webhook setup or not
  const payloadUrl = isDev
    ? env.DEV_WEBHOOK_PAYLOAD_URL
    : env.PROD_WEBHOOK_PAYLOAD_URL ??
      (process.env.VERCEL_URL && VERCEL_PAYLOAD_URL);

  if (!payloadUrl) {
    console.warn(
      `Warning: ${
        isDev ? "DEV_WEBHOOK_PAYLOAD_URL" : "PROD_WEBHOOK_PAYLOAD_URL"
      } is not set. Webhook events will not be received.`
    );
    return;
  }

  // delete old webhook with VERCEL url if PROD url available.
  if (!isDev) await deleteVercelWebhook();
  // If PROD url removed cannot remove its webhook, as removed PROD url is not available during new build.

  const { data, error } = await tryCatch(
    octokit.rest.orgs.createWebhook({
      org: env.GITHUB_ORG_NAME,
      name: "web",
      active: true,
      events: SUBSCRIBED_EVENTS,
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

  if (!error) {
    console.log("[ ✓ ] New webhook created:", payloadUrl);
  }
}

async function deleteVercelWebhook() {
  // in case you change the PROD_WEBHOOK_PAYLOAD_URL
  // we need to delete the old webhook with VERCEL_PAYLOAD_URL
  if (
    env.PROD_WEBHOOK_PAYLOAD_URL &&
    env.PROD_WEBHOOK_PAYLOAD_URL !== VERCEL_PAYLOAD_URL
  ) {
    const webhooks = await octokit.rest.orgs.listWebhooks({
      org: env.GITHUB_ORG_NAME,
    });

    const vercelHooks = webhooks.data.filter(
      (item) =>
        item.events.length === SUBSCRIBED_EVENTS.length &&
        item.events.every((val, idx) => val === SUBSCRIBED_EVENTS[idx]) &&
        item.config.url === VERCEL_PAYLOAD_URL
    );

    await Promise.all(
      vercelHooks.map((hook) =>
        octokit.rest.orgs.deleteWebhook({
          org: env.GITHUB_ORG_NAME,
          hook_id: hook.id,
        })
      )
    );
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
