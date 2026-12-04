import { ok } from '@/lib/apiResponse.js';
import { clearSessionCookie } from '@/lib/auth.js';

export async function POST() {
  const response = ok({ loggedOut: true });
  return clearSessionCookie(response);
}
