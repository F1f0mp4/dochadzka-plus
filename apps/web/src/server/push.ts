import 'server-only';
import { getMessages, resolveLocale } from '@dochadzka/shared/i18n';
import { createTranslator } from 'next-intl';
import { createAdminClient } from '@/lib/supabase/admin';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** A "quiz started" push older than this is no longer useful; it is dropped instead of sent. */
const QUIZ_STARTED_TTL_MS = 15 * 60_000;

export type OutboxRow = {
  id: number;
  user_id: string;
  kind: 'quiz_started' | 'attendance_low';
  data: Record<string, string | number>;
  created_at: string;
  locale: string | null;
};

export type ExpoMessage = {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  sound: 'default';
  channelId: 'default';
  ttl?: number;
};

/** Pure: outbox rows + tokens → Expo messages in each student's language. */
export function buildMessages(
  rows: OutboxRow[],
  tokensByUser: Map<string, string[]>,
  now: number,
): ExpoMessage[] {
  const out: ExpoMessage[] = [];
  for (const row of rows) {
    if (row.kind === 'quiz_started' && now - Date.parse(row.created_at) > QUIZ_STARTED_TTL_MS)
      continue;
    const locale = resolveLocale(row.locale ?? 'sk');
    const t = createTranslator({ locale, messages: getMessages(locale), namespace: 'push' });
    const text =
      row.kind === 'quiz_started'
        ? {
            title: t('quizStarted.title'),
            body: t('quizStarted.body', { subject: String(row.data.subject ?? '') }),
          }
        : {
            title: t('attendanceLow.title'),
            body: t('attendanceLow.body', {
              subject: String(row.data.subject ?? ''),
              percent: String(row.data.percent ?? ''),
              minimum: String(row.data.minimum ?? ''),
            }),
          };
    for (const to of tokensByUser.get(row.user_id) ?? []) {
      out.push({
        to,
        ...text,
        data: { kind: row.kind, ...row.data },
        sound: 'default',
        channelId: 'default',
        ...(row.kind === 'quiz_started' ? { ttl: QUIZ_STARTED_TTL_MS / 1000 } : {}),
      });
    }
  }
  return out;
}

type Ticket = { status: 'ok' | 'error'; details?: { error?: string } };

/**
 * Sends pending push_outbox rows through the Expo push service and marks them sent. Rows are filled
 * by database triggers (quiz started, attendance below the minimum). Safe to call repeatedly.
 */
export async function dispatchPush(): Promise<{ sent: number; skipped?: 'not_configured' }> {
  const admin = createAdminClient();
  if (!admin) return { sent: 0, skipped: 'not_configured' };

  const { data: pending, error } = await admin
    .from('push_outbox')
    .select('id, user_id, kind, data, created_at, profiles(locale)')
    .is('sent_at', null)
    .order('id')
    .limit(500)
    .returns<(Omit<OutboxRow, 'locale'> & { profiles: { locale: string } | null })[]>();
  if (error) throw error;
  if (!pending?.length) return { sent: 0 };

  const rows: OutboxRow[] = pending.map((r) => ({ ...r, locale: r.profiles?.locale ?? null }));
  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const { data: tokens } = await admin
    .from('push_tokens')
    .select('token, user_id')
    .in('user_id', userIds)
    .returns<{ token: string; user_id: string }[]>();
  const tokensByUser = new Map<string, string[]>();
  for (const t of tokens ?? [])
    tokensByUser.set(t.user_id, [...(tokensByUser.get(t.user_id) ?? []), t.token]);

  // Mark first, so overlapping calls do not send twice. A failed request is not retried.
  await admin
    .from('push_outbox')
    .update({ sent_at: new Date().toISOString() })
    .in(
      'id',
      rows.map((r) => r.id),
    );

  const messages = buildMessages(rows, tokensByUser, Date.now());
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (process.env.EXPO_ACCESS_TOKEN)
    headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;

  const dead: string[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(chunk),
      });
      const body = (await res.json()) as { data?: Ticket[] };
      body.data?.forEach((ticket, j) => {
        if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered')
          dead.push(chunk[j]!.to);
      });
    } catch (e) {
      console.error('push: Expo request failed', e);
    }
  }
  if (dead.length) await admin.from('push_tokens').delete().in('token', dead);
  return { sent: messages.length };
}
