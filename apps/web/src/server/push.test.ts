import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { buildMessages } = await import('./push');

const now = Date.parse('2026-12-12T10:00:00Z');
const tokens = new Map([
  ['u1', ['ExponentPushToken[a]', 'ExponentPushToken[b]']],
  ['u2', ['ExponentPushToken[c]']],
]);

describe('buildMessages', () => {
  it('renders each student in their language, one message per device', () => {
    const msgs = buildMessages(
      [
        {
          id: 1,
          user_id: 'u1',
          kind: 'quiz_started',
          data: { subject: 'Databázy' },
          created_at: '2026-12-12T09:58:00Z',
          locale: 'sk',
        },
        {
          id: 2,
          user_id: 'u2',
          kind: 'attendance_low',
          data: { subject: 'Databázy', percent: 71, minimum: 80 },
          created_at: '2026-12-12T09:00:00Z',
          locale: 'en',
        },
      ],
      tokens,
      now,
    );
    expect(msgs).toHaveLength(3);
    expect(msgs[0]).toMatchObject({
      to: 'ExponentPushToken[a]',
      title: 'Kvíz práve začal',
      data: { kind: 'quiz_started' },
    });
    expect(msgs[0]!.body).toContain('Databázy');
    expect(msgs[2]).toMatchObject({
      title: 'Attendance below the minimum',
      body: 'Databázy: 71 % (minimum 80 %).',
    });
  });

  it('drops stale "quiz started" pushes and users without a device', () => {
    expect(
      buildMessages(
        [
          {
            id: 1,
            user_id: 'u1',
            kind: 'quiz_started',
            data: { subject: 'X' },
            created_at: '2026-12-12T09:00:00Z',
            locale: 'sk',
          },
          {
            id: 2,
            user_id: 'u3',
            kind: 'attendance_low',
            data: {},
            created_at: '2026-12-12T09:59:00Z',
            locale: 'sk',
          },
        ],
        tokens,
        now,
      ),
    ).toEqual([]);
  });
});
