import { ApiError, http } from "./client";
import type {
  AppConfig,
  Counts,
  CreateCampaignInput,
  CreateCampaignResult,
  CsvPreview,
  EmailDetail,
  EmailGroup,
  EmailListItem,
  Paginated,
  Sender,
  SlackStatus,
  User,
} from "./types";

// null = not logged in (401), anything else is a real error
export async function getMe(): Promise<User | null> {
  try {
    return await http.get<User>("/api/me");
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
}

export const logout = () => http.post<void>("/auth/logout");
export const getConfig = () => http.get<AppConfig>("/api/config");
export const getSenders = () => http.get<Sender[]>("/api/senders");
export const getCounts = () => http.get<Counts>("/api/emails/counts");

// With a search term we use Elasticsearch; otherwise the plain Postgres list.
export function listEmails(opts: { status: EmailGroup; q: string; page: number; pageSize?: number }) {
  const params = new URLSearchParams({ status: opts.status, page: String(opts.page), pageSize: String(opts.pageSize ?? 20) });
  if (opts.q.trim()) {
    params.set("q", opts.q.trim());
    return http.get<Paginated<EmailListItem>>(`/api/search?${params}`);
  }
  return http.get<Paginated<EmailListItem>>(`/api/emails?${params}`);
}

export const getEmail = (id: string) => http.get<EmailDetail>(`/api/emails/${id}`);
export const cancelEmail = (id: string) => http.post<{ ok: true }>(`/api/emails/${id}/cancel`);

export function previewCsv(file: File) {
  const form = new FormData();
  form.append("file", file);
  return http.upload<CsvPreview>("/api/csv/preview", form);
}

export const createCampaign = (input: CreateCampaignInput) => http.post<CreateCampaignResult>("/api/campaigns", input);
export const getSlackStatus = () => http.get<SlackStatus>("/api/integrations/slack");
export const disconnectSlack = () => http.delete<void>("/api/integrations/slack");
