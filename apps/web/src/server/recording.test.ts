import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
const admin = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin.client }));
const { baseAudioType, purgeExpiredAudio } = await import('./recording');

describe('baseAudioType', () => {
  it('strips codec parameters and rejects other types', () => {
    expect(baseAudioType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(baseAudioType('AUDIO/MP4')).toBe('audio/mp4');
    expect(baseAudioType('video/webm')).toBeNull();
  });
});

describe('purgeExpiredAudio', () => {
  it('skips without the secret key', async () => {
    admin.client = null;
    expect(await purgeExpiredAudio()).toEqual({ deleted: 0, skipped: 'not_configured' });
  });

  it('removes expired files and keeps the rows (transcripts)', async () => {
    const due = [
      { id: 'a', storage_path: 'l1/p0.webm' },
      { id: 'b', storage_path: 'l1/p1.webm' },
    ];
    let batches = [due, []];
    const query = {
      select: () => query,
      eq: () => query,
      not: () => query,
      lte: (_col: string, iso: string) => {
        expect(iso).toBe('2026-12-20T03:00:00.000Z');
        return query;
      },
      limit: () => query,
      returns: async () => ({ data: batches.shift(), error: null }),
    };
    const update = vi.fn(() => ({ in: async () => ({ error: null }) }));
    const remove = vi.fn(async () => ({ error: null }));
    admin.client = {
      from: () => ({ ...query, update }),
      storage: { from: () => ({ remove }) },
    };
    expect(await purgeExpiredAudio(new Date('2026-12-20T03:00:00Z'))).toEqual({ deleted: 2 });
    expect(remove).toHaveBeenCalledWith(['l1/p0.webm', 'l1/p1.webm']);
    expect(update).toHaveBeenCalledWith({
      storage_path: null,
      audio_deleted_at: '2026-12-20T03:00:00.000Z',
    });
    batches = [];
  });
});
