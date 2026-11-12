export function devicePasskeyName(navigatorInfo = globalThis.navigator || {}) {
  const ua = String(navigatorInfo.userAgent || '');
  const platform = /iPad/i.test(ua) || /Macintosh/i.test(ua) && Number(navigatorInfo.maxTouchPoints) > 1 ? 'iPad' : /iPhone/i.test(ua) ? 'iPhone' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : /CrOS/i.test(ua) ? 'Chromebook' : /Linux/i.test(ua) ? 'Linux' : 'This device';
  const browser = /Edg(?:A|iOS)?\//i.test(ua) ? 'Edge' : /SamsungBrowser\//i.test(ua) ? 'Samsung Internet' : /Firefox\/|FxiOS\//i.test(ua) ? 'Firefox' : /Chrome\/|CriOS\//i.test(ua) ? 'Chrome' : /Safari\//i.test(ua) ? 'Safari' : '';
  return browser ? `${platform} · ${browser}` : platform;
}
