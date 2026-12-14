'use server';
import { submitPilotRequest, type PilotOutcome } from '@/server/pilot';
import { HONEYPOT } from './pilot-form';

export type PilotFormState = PilotOutcome | null;

export async function pilotRequestAction(
  _prev: PilotFormState,
  form: FormData,
): Promise<PilotFormState> {
  // Pretend success so a bot gets no signal, but store nothing.
  if (String(form.get(HONEYPOT) ?? '') !== '') return { ok: true };
  return submitPilotRequest({
    name: form.get('name') ?? '',
    faculty: form.get('faculty') ?? '',
    email: String(form.get('email') ?? '').trim(),
    message: form.get('message') ?? '',
  });
}
