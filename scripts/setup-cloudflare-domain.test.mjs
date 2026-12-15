import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMacLaunchAgentPlist,
  buildTunnelConfigYaml,
  defaultTunnelName,
  normalizeHost,
  parseArgs,
  parseEnvText,
  registrableDomain,
  resolveDomainPair,
  upsertEnvContent,
} from './setup-cloudflare-domain.mjs';

test('normalizeHost strips scheme, port, trailing slashes and lowercases', () => {
  assert.equal(normalizeHost('  HTTPS://OS.CongTy.VN:443/path '), 'os.congty.vn');
  assert.equal(normalizeHost('tenmien.com.vn.'), 'tenmien.com.vn');
});

test('registrableDomain handles standard TLDs and 2-part ccTLDs like .com.vn', () => {
  assert.equal(registrableDomain('os.congty.vn'), 'congty.vn');
  assert.equal(registrableDomain('bot.congty.com.vn'), 'congty.com.vn');
  assert.equal(registrableDomain('a.b.congty.co.uk'), 'congty.co.uk');
  assert.equal(registrableDomain('invalid'), null);
});

test('resolveDomainPair expands root domain into os. and bot.', () => {
  assert.deepEqual(resolveDomainPair({ domain: 'congty.vn' }), {
    osHost: 'os.congty.vn',
    botHost: 'bot.congty.vn',
    rootDomain: 'congty.vn',
  });
  assert.deepEqual(resolveDomainPair({ osHost: 'https://app.congty.com.vn/', botHost: 'gb.congty.com.vn' }), {
    osHost: 'app.congty.com.vn',
    botHost: 'gb.congty.com.vn',
    rootDomain: 'congty.com.vn',
  });
});

test('resolveDomainPair rejects cross-site domains and identical hosts', () => {
  assert.throws(
    () => resolveDomainPair({ osHost: 'os.abc.vn', botHost: 'bot.xyz.vn' }),
    /SameSite=Strict/,
  );
  assert.throws(
    () => resolveDomainPair({ osHost: 'os.abc.com.vn', botHost: 'bot.xyz.com.vn' }),
    /SameSite=Strict/,
  );
  assert.throws(
    () => resolveDomainPair({ osHost: 'os.abc.vn', botHost: 'os.abc.vn' }),
    /không được trùng/,
  );
});

test('upsertEnvContent preserves existing keys and uncomments commented targets', () => {
  const original = [
    'AIOS_PORT=4580',
    'AIOS_ENCRYPTION_KEY=super-secret-keep-me',
    '# AIOS_PUBLIC_URL=https://os.tenmien.vn',
    '# AIOS_GENBOT_PUBLIC_URL=https://bot.tenmien.vn',
    '',
  ].join('\n');

  const updated = upsertEnvContent(original, {
    AIOS_PUBLIC_URL: 'https://os.mybiz.vn',
    AIOS_GENBOT_PUBLIC_URL: 'https://bot.mybiz.vn',
  });
  const map = parseEnvText(updated);
  assert.equal(map.get('AIOS_PORT'), '4580');
  assert.equal(map.get('AIOS_ENCRYPTION_KEY'), 'super-secret-keep-me');
  assert.equal(map.get('AIOS_PUBLIC_URL'), 'https://os.mybiz.vn');
  assert.equal(map.get('AIOS_GENBOT_PUBLIC_URL'), 'https://bot.mybiz.vn');

  // Re-running updates in place without duplicating lines
  const updatedAgain = upsertEnvContent(updated, {
    AIOS_PUBLIC_URL: 'https://app.mybiz.vn',
    AIOS_GENBOT_PUBLIC_URL: 'https://gb.mybiz.vn',
  });
  assert.equal(updatedAgain.match(/^AIOS_PUBLIC_URL=/gm)?.length, 1);
  assert.equal(parseEnvText(updatedAgain).get('AIOS_PUBLIC_URL'), 'https://app.mybiz.vn');
});

test('buildTunnelConfigYaml and buildMacLaunchAgentPlist generate valid config', () => {
  const yaml = buildTunnelConfigYaml({
    tunnelId: '11111111-2222-3333-4444-555555555555',
    credentialsFile: 'C:\\Users\\demo\\.cloudflared\\11111111.json',
    osHost: 'os.mybiz.vn',
    botHost: 'bot.mybiz.vn',
    aiosPort: 4580,
    genbotPort: 9799,
  });
  assert.match(yaml, /^tunnel: 11111111-2222-3333-4444-555555555555$/m);
  assert.match(yaml, /credentials-file: 'C:\\Users\\demo\\\.cloudflared\\11111111\.json'/);
  assert.match(yaml, /hostname: os\.mybiz\.vn\n\s+service: http:\/\/127\.0\.0\.1:4580/);
  assert.match(yaml, /hostname: bot\.mybiz\.vn\n\s+service: http:\/\/127\.0\.0\.1:9799/);
  assert.match(yaml, /service: http_status:404/);

  const plist = buildMacLaunchAgentPlist({
    cloudflaredBin: '/opt/homebrew/bin/cloudflared',
    configPath: '/Users/demo/.cloudflared/aios-config.yml',
    logPath: '/Users/demo/AIOS/data/cloudflared.log',
  });
  assert.match(plist, /<string>com\.founderos\.cloudflared<\/string>/);
  assert.match(plist, /<string>\/Users\/demo\/\.cloudflared\/aios-config\.yml<\/string>/);
});

test('parseArgs and defaultTunnelName parse CLI options accurately', () => {
  assert.equal(defaultTunnelName('congty.com.vn'), 'aios-congty-com-vn');
  const opts = parseArgs(['congty.vn', '--dry-run', '--relogin', '--create-passcode', 'Admin', '--passcode-role', 'admin']);
  assert.equal(opts.domain, 'congty.vn');
  assert.equal(opts.dryRun, true);
  assert.equal(opts.relogin, true);
  assert.equal(opts.createPasscodeName, 'Admin');
  assert.equal(opts.passcodeRole, 'admin');
});
