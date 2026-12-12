import { getTranslations } from 'next-intl/server';
import { formatDuration, toCsv } from '@dochadzka/shared/results';
import { getProfile } from '@/lib/auth';
import { getLessonDetail } from '@/server/lessons';
import { getLessonResults } from '@/server/quiz';

/** "Exportovať CSV" — semicolon CSV with BOM so Excel (SK locale) opens it with diacritics intact. */
export async function GET(_req: Request, ctx: RouteContext<'/app/lessons/[id]/results/export'>) {
  const { id } = await ctx.params;
  const profile = await getProfile();
  if (!profile || (profile.role !== 'teacher' && profile.role !== 'admin')) {
    return new Response(null, { status: 401 });
  }
  const lesson = await getLessonDetail(id, profile.id).catch(() => null);
  const data = lesson ? await getLessonResults(id) : null;
  if (!lesson || !data) return new Response(null, { status: 404 });

  const t = await getTranslations('teacher.results');
  const ts = await getTranslations('status');
  const csv = toCsv([
    [
      t('csvRank'),
      t('csvName'),
      t('csvEmail'),
      t('csvScore'),
      t('csvCorrect'),
      t('csvPoints'),
      t('csvTime'),
      t('csvStatus'),
      t('csvSource'),
    ],
    ...data.rows.map((r) => [
      r.rank,
      r.fullName,
      r.email,
      r.scorePct,
      r.correct === null ? null : `${r.correct}/${r.total}`,
      r.points,
      r.totalMs === null ? null : formatDuration(r.totalMs),
      r.status ? ts(r.status) : null,
      r.source === 'override' ? t('sourceOverride') : r.source === 'quiz' ? t('sourceQuiz') : null,
    ]),
  ]);
  const date = lesson.starts_at.slice(0, 10);
  const code = (lesson.subject?.code ?? 'hodina').replace(/[^\w-]/g, '');
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="dochadzka-${code}-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
