const path = require('node:path');
const auth = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/auth.js'));
const firebaseApi = require(path.join(process.env.APPDATA, 'npm/node_modules/firebase-tools/lib/api.js'));
const { OAuth2Client } = require('google-auth-library');

async function client(email) {
  const account = auth.getAllAccounts().find(row => row.user.email.toLowerCase() === email.toLowerCase());
  if (!account) throw new Error('Requested Firebase account is not signed in');
  const oauth = new OAuth2Client(firebaseApi.clientId(), firebaseApi.clientSecret());
  oauth.setCredentials({ refresh_token: account.tokens.refresh_token, access_token: account.tokens.access_token, expiry_date: account.tokens.expires_at });
  const token = await oauth.getAccessToken();
  return async (url, options = {}) => {
    const response = await fetch(url, {
      ...options,
      headers: { Authorization: 'Bearer ' + token.token, 'Content-Type': 'application/json', ...options.headers },
    });
    const result = await response.json();
    if (!response.ok) throw new Error(`Google API returned ${response.status}: ${result.error?.message || 'request failed'}`);
    return result;
  };
}
module.exports = { client };
