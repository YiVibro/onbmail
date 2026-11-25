import { decrypt, encrypt } from "../../lib/crypto";
import { prisma } from "../../lib/prisma";

export async function getSlackIntegration(userId: string) {
  return prisma.slackIntegration.findUnique({ where: { userId } });
}

export async function disconnectSlack(userId: string) {
  await prisma.slackIntegration.deleteMany({ where: { userId } });
}

export async function saveSlackIntegration(
  userId: string,
  data: { webhookUrl: string; channel?: string; teamName?: string },
) {
  const row = { webhookUrlEnc: encrypt(data.webhookUrl), channel: data.channel ?? null, teamName: data.teamName ?? null };
  await prisma.slackIntegration.upsert({ where: { userId }, create: { userId, ...row }, update: row });
}

// Posts to the user's incoming webhook. Returns normally only if Slack accepted the message.
export async function sendSlackMessage(userId: string, text: string) {
  const integration = await getSlackIntegration(userId);
  if (!integration) throw new Error("Slack is not connected");

  const url = decrypt(integration.webhookUrlEnc);
  // Defense in depth: only ever POST to Slack's webhook host.
  if (new URL(url).hostname !== "hooks.slack.com") throw new Error("Unexpected webhook host");

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(8000),
  });
  if (res.ok) return;

  // Revoked / removed webhook: forget it so the user can reconnect cleanly.
  if ([403, 404, 410].includes(res.status)) await disconnectSlack(userId);
  throw new Error(`Slack responded ${res.status}`);
}
