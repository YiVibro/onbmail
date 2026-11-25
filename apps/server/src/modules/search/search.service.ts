import { EMAIL_INDEX, es } from "../../lib/elastic";
import { prisma } from "../../lib/prisma";

// Postgres is the source of truth; this index is a disposable copy used only for search.
// Anything here can be rebuilt with `npm run search:reindex`.
export interface EmailDoc {
  userId: string;
  campaignId: string;
  toEmail: string;
  subject: string;
  body: string;
  status: string;
  senderEmail: string;
  scheduledAt: string;
  sentAt: string | null;
  updatedAt: string;
  previewUrl: string | null;
  lastError: string | null;
}

let ensured: Promise<void> | null = null;

// Memoized so many index jobs starting at once create the index only once.
export function ensureIndex(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      const exists = await es.indices.exists({ index: EMAIL_INDEX });
      if (!exists) {
        await es.indices.create({
          index: EMAIL_INDEX,
          mappings: {
            properties: {
              userId: { type: "keyword" },
              campaignId: { type: "keyword" },
              toEmail: { type: "text", fields: { keyword: { type: "keyword" } } },
              subject: { type: "text" },
              body: { type: "text" },
              status: { type: "keyword" },
              senderEmail: { type: "keyword" },
              scheduledAt: { type: "date" },
              sentAt: { type: "date" },
              updatedAt: { type: "date" },
              previewUrl: { type: "keyword", index: false },
              lastError: { type: "text", index: false },
            },
          },
        });
      }
    })().catch((err) => {
      ensured = null; // allow a retry on the next call
      throw err;
    });
  }
  return ensured;
}

const rowInclude = { campaign: { select: { subject: true, bodyText: true } }, sender: { select: { fromEmail: true } } } as const;

type Row = NonNullable<Awaited<ReturnType<typeof loadRow>>>;

function loadRow(id: string) {
  return prisma.emailJob.findUnique({ where: { id }, include: rowInclude });
}

export function toDoc(r: Row): EmailDoc {
  return {
    userId: r.userId,
    campaignId: r.campaignId,
    toEmail: r.toEmail,
    subject: r.campaign.subject,
    body: r.campaign.bodyText,
    status: r.status,
    senderEmail: r.sender.fromEmail,
    scheduledAt: r.scheduledAt.toISOString(),
    sentAt: r.sentAt ? r.sentAt.toISOString() : null,
    updatedAt: r.updatedAt.toISOString(),
    previewUrl: r.previewUrl,
    lastError: r.lastError,
  };
}

// Always indexes the CURRENT Postgres state, so duplicate or out-of-order index jobs are harmless.
export async function indexEmailById(id: string) {
  await ensureIndex();
  const row = await loadRow(id);
  if (!row) {
    await es.delete({ index: EMAIL_INDEX, id }, { ignore: [404] });
    return;
  }
  await es.index({ index: EMAIL_INDEX, id, document: toDoc(row) });
}

export async function reindexAll() {
  await ensureIndex();
  let cursor: string | undefined;
  let total = 0;
  for (;;) {
    const rows = await prisma.emailJob.findMany({
      orderBy: { id: "asc" },
      take: 1000,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      include: rowInclude,
    });
    if (rows.length === 0) break;
    const res = await es.bulk({
      operations: rows.flatMap((r) => [{ index: { _index: EMAIL_INDEX, _id: r.id } }, toDoc(r)]),
    });
    if (res.errors) console.error("Some documents failed to index in this batch");
    total += rows.length;
    cursor = rows[rows.length - 1].id;
  }
  return total;
}

const STATUS_GROUPS = { scheduled: ["SCHEDULED", "SENDING"], sent: ["SENT", "FAILED"] } as const;

export async function searchEmails(opts: {
  userId: string;
  q?: string;
  status?: "scheduled" | "sent";
  page: number;
  pageSize: number;
}) {
  await ensureIndex();
  const filter: object[] = [{ term: { userId: opts.userId } }]; // tenant isolation, always
  if (opts.status) filter.push({ terms: { status: [...STATUS_GROUPS[opts.status]] } });
  else filter.push({ terms: { status: ["SCHEDULED", "SENDING", "SENT", "FAILED"] } });

  const q = opts.q?.trim();
  const res = await es.search<EmailDoc>({
    index: EMAIL_INDEX,
    from: (opts.page - 1) * opts.pageSize,
    size: opts.pageSize,
    query: {
      bool: {
        filter,
        must: q
          ? [{ multi_match: { query: q, fields: ["subject^2", "toEmail", "body"], operator: "and", fuzziness: "AUTO" } }]
          : [{ match_all: {} }],
      },
    },
    // With a query: relevance. Without: same ordering as the plain lists.
    sort: q
      ? undefined
      : opts.status === "scheduled"
        ? [{ scheduledAt: "asc" }]
        : [{ updatedAt: "desc" }],
  });

  const total = typeof res.hits.total === "number" ? res.hits.total : (res.hits.total?.value ?? 0);
  return {
    total,
    page: opts.page,
    pageSize: opts.pageSize,
    items: res.hits.hits.map((h) => {
      const d = h._source!;
      return {
        id: h._id,
        toEmail: d.toEmail,
        status: d.status,
        scheduledAt: d.scheduledAt,
        sentAt: d.sentAt,
        previewUrl: d.previewUrl,
        lastError: d.lastError,
        subject: d.subject,
        preview: d.body.slice(0, 120),
      };
    }),
  };
}
