export async function verifyPackage(url, request = fetch) {
  const match = /^https:\/\/www\.npmjs\.com\/package\/(@sudhanshu1402\/[a-z0-9-]+)$/.exec(url);
  if (!match) return false;
  const name = match[1];
  const response = await request('https://registry.npmjs.org/' + name + '/latest', {
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) return false;
  const pkg = await response.json();
  return pkg.name === name && typeof pkg.version === 'string' && pkg.version.length > 0;
}
