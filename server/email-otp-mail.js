// TODO: this is the login-code sender. It follows the same Gmail API shape as
// migration-runtime/googleDrive.js getNextDayInfoGmailClient, but it refuses to
// embed that file's fallback client secret. Configure one of the env pairs below.
const missing = 'Email codes are not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN (or GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, and GMAIL_REFRESH_TOKEN), or GOOGLE_CLIENT_EMAIL and GOOGLE_PRIVATE_KEY. Optional: GMAIL_USER and HAS_EMAIL_OTP_FROM.';

function env(name) {
  return String(process.env[name] || '').trim();
}

export async function sendLoginCode({ to, code }) {
  const refresh = env('GOOGLE_REFRESH_TOKEN') || env('GMAIL_REFRESH_TOKEN');
  const clientId = env('GOOGLE_CLIENT_ID') || env('GMAIL_CLIENT_ID');
  const clientSecret = env('GOOGLE_CLIENT_SECRET') || env('GMAIL_CLIENT_SECRET');
  const serviceEmail = env('GOOGLE_CLIENT_EMAIL');
  const serviceKey = env('GOOGLE_PRIVATE_KEY').replace(/\\n/g, '\n');
  const userId = env('GMAIL_USER') || 'me';
  if (!to || !/^\d{6}$/.test(String(code || ''))) throw Object.assign(new Error('Unable to send a verification code.'), { status: 500, code: 'EMAIL_OTP_SEND' });
  let auth;
  const { google } = await import('googleapis');
  if (refresh && clientId && clientSecret) {
    auth = new google.auth.OAuth2(clientId, clientSecret, env('GOOGLE_REDIRECT_URI') || env('GMAIL_REDIRECT_URI') || 'http://localhost');
    auth.setCredentials({ refresh_token: refresh });
  } else if (serviceEmail && serviceKey) {
    auth = new google.auth.JWT({ email: serviceEmail, key: serviceKey, scopes: ['https://www.googleapis.com/auth/gmail.send'] });
  } else {
    throw Object.assign(new Error(missing), { status: 503, code: 'EMAIL_OTP_UNCONFIGURED' });
  }
  const from = env('HAS_EMAIL_OTP_FROM') || env('GMAIL_USER');
  const raw = [
    `To: ${to}`,
    ...(from ? [`From: ${from}`] : []),
    'Subject: Your HAS-STATION verification code',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    '',
    `Your HAS-STATION verification code is ${code}. It expires in 10 minutes and can be used once.`,
  ].join('\r\n');
  const gmail = google.gmail({ version: 'v1', auth });
  const sent = await gmail.users.messages.send({ userId, requestBody: { raw: Buffer.from(raw).toString('base64url') } }, { timeout: 30000, retry: false });
  if (!sent.data?.id) throw Object.assign(new Error('Email delivery was not acknowledged.'), { status: 503, code: 'EMAIL_OTP_SEND' });
  return { id: sent.data.id };
}
