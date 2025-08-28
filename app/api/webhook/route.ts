import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Webhooks } from "@octokit/webhooks";
import { env } from "~env";

const webhooks = new Webhooks({
  secret: env.WEBHOOK_SECRET,
});

const verifyWebhook = async (req: Request) => {
  const signature = req.headers.get("x-hub-signature-256");
  const body = await req.text();

  if (!signature || !(await webhooks.verify(body, signature))) {
    return { verified: false, body: "null" };
  }

  return { verified: true, body };
};

export async function POST(req: Request) {
  const { verified, body } = await verifyWebhook(req);

  console.log(verified, JSON.parse(body));

  // on event, sign, add on event handlers, and verify and recieve with tryCatch
  // https://github.com/octokit/webhooks.js?tab=readme-ov-file#webhookson

  return new NextResponse(null, { status: 200 });
}
