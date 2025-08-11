import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Webhooks } from "@octokit/webhooks";

const webhooks = new Webhooks({
  secret: process.env.WEBHOOK_SECRET!,
});

const verifyWebhook = async (req: Request) => {
  const signature = req.headers.get("x-hub-signature-256");
  const body = await req.text();

  if (!signature || !(await webhooks.verify(body, signature))) {
    return { verified: false, body: null };
  }

  return { verified: true, body };
};

export async function POST(req: Request) {
  const signature = req.headers.get("x-hub-signature-256");
  const { verified, body } = await verifyWebhook(req);
  console.log(verified, body);

  // try {
  //   event = stripe.webhooks.constructEvent(
  //     body,
  //     signature,
  //     process.env.STRIPE_WEBHOOK_SECRET!
  //   );
  // } catch (error: any) {
  //   return new NextResponse(`Webhook Error: ${error.message}`, { status: 400 });
  // }

  return new NextResponse(null, { status: 200 });
}
