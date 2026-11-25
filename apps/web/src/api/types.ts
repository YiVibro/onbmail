export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface Sender {
  id: string;
  name: string;
  fromEmail: string;
  isActive: boolean;
}

export type EmailStatus = "SCHEDULED" | "SENDING" | "SENT" | "FAILED" | "CANCELLED";
export type EmailGroup = "scheduled" | "sent";

export interface EmailListItem {
  id: string;
  toEmail: string;
  status: EmailStatus;
  scheduledAt: string;
  sentAt: string | null;
  previewUrl: string | null;
  lastError: string | null;
  subject: string;
  preview: string;
}

export interface Paginated<T> {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
}

export interface EmailDetail {
  id: string;
  toEmail: string;
  status: EmailStatus;
  scheduledAt: string;
  sentAt: string | null;
  previewUrl: string | null;
  lastError: string | null;
  attempts: number;
  campaign: { subject: string; bodyHtml: string };
  sender: { name: string; fromEmail: string };
}

export interface Counts {
  scheduled: number;
  sent: number;
}

export interface CsvPreview {
  count: number;
  emails: string[];
  invalid: string[];
  duplicates: number;
}

export interface AppConfig {
  minDelaySeconds: number;
  maxHourlyLimit: number;
  windowSeconds: number;
}

export interface SlackStatus {
  connected: boolean;
  channel?: string | null;
  teamName?: string | null;
}

export interface CreateCampaignInput {
  senderId: string;
  subject: string;
  bodyHtml: string;
  recipients: string[];
  startAt?: string;
  delaySeconds?: number;
  hourlyLimit?: number;
}

export interface CreateCampaignResult {
  id: string;
  totalRecipients: number;
  delaySeconds: number;
  hourlyLimit: number;
  startAt: string;
  enqueued: boolean;
}
