/**
 * University SSO is a non-goal for the MVP (CLAUDE.md §11). This interface is the seam a real
 * provider (e.g. SAML via Supabase Auth) plugs into later; the stub always reports "unavailable".
 */
export interface SsoProvider {
  readonly id: string;
  isAvailable(): boolean;
  /** Returns the URL to redirect the browser to. */
  startSignIn(redirectTo: string): Promise<string>;
}

export const stubSsoProvider: SsoProvider = {
  id: 'university-sso-stub',
  isAvailable: () => false,
  async startSignIn() {
    throw new Error('University SSO is not configured');
  },
};
