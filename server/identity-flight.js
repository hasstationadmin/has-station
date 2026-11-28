// Coalesce simultaneous checks of the same identity. Each caller still applies
// the existing expiry, passkey-session and account-status checks independently.
export function createIdentityFlight(){const pending=new Map();return function run(key,check){if(pending.has(key))return pending.get(key);const task=Promise.resolve().then(check).finally(()=>{if(pending.get(key)===task)pending.delete(key);});pending.set(key,task);return task;};}
