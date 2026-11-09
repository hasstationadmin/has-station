// Primary identity validation includes revoked tokens, password provider and account status.
export function createAuthenticator(verifyIdentity) {
  return async req => {
    const user = await verifyIdentity(req);
    if (!user.emailVerified) {
      throw Object.assign(new Error('Verify your email address before signing in.'), {
        status: 403, code: 'EMAIL_VERIFICATION_REQUIRED',
      });
    }
    return user;
  };
}
