import nodemailer from "nodemailer";
import { encrypt } from "../../lib/crypto";
import { prisma } from "../../lib/prisma";

export const DEFAULT_SENDER_COUNT = 2;

// Creates a real Ethereal SMTP account (fake inbox; mail is captured, never delivered).
export async function createEtherealSender(userId: string, label: string) {
  const account = await nodemailer.createTestAccount();
  return prisma.sender.create({
    data: {
      userId,
      name: label,
      fromEmail: account.user,
      smtpHost: account.smtp.host,
      smtpPort: account.smtp.port,
      smtpUser: account.user,
      smtpPassEnc: encrypt(account.pass),
    },
    select: publicSelect,
  });
}

export const publicSelect = {
  id: true,
  name: true,
  fromEmail: true,
  isActive: true,
  createdAt: true,
} as const; // never expose smtpPassEnc

export async function listSenders(userId: string) {
  return prisma.sender.findMany({
    where: { userId },
    select: publicSelect,
    orderBy: { createdAt: "asc" },
  });
}

// First login (or a retry after Ethereal was unreachable) gives the user usable senders.
export async function ensureDefaultSenders(userId: string) {
  const existing = await prisma.sender.count({ where: { userId } });
  for (let i = existing; i < DEFAULT_SENDER_COUNT; i++) {
    await createEtherealSender(userId, `Ethereal Sender ${i + 1}`);
  }
}
