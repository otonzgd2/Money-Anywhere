const { spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');

if (require.main === module) {
  const root = path.resolve(__dirname, '../../../..');
  const temp = mkdtempSync(path.join(__dirname, 'runtime-contract-'));
  const cmd = process.env.ComSpec || 'cmd.exe';
  const env = {};
  for (const name of ['Path', 'PATHEXT', 'ComSpec', 'SystemRoot', 'WINDIR']) {
    if (process.env[name] !== undefined) env[name] = process.env[name];
  }
  Object.assign(env, {
    TMP: temp, TEMP: temp, TMPDIR: temp,
    NODE_OPTIONS: `--require "${__filename.replaceAll('\\', '/')}"`,
    npm_config_cache: path.join(temp, 'npm-cache'),
    npm_config_userconfig: path.join(temp, 'npmrc'),
    npm_config_globalconfig: path.join(temp, 'npmrc-global'),
    npm_config_update_notifier: 'false'
  });
  try {
    const result = spawnSync(cmd, ['/d', '/c', 'npm.cmd --prefix contracts test'], {
      cwd: root, env, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, windowsHide: true
    });
    const exit = result.status ?? 1;
    const log = [
      '$ npm.cmd --prefix contracts test',
      `Node ${process.version}. Temporary state and npm cache. Native HTTP fetch restricted to loopback.`,
      result.stdout, result.stderr, result.error?.message, `Process exit code ${exit}`, ''
    ].filter(line => line !== undefined && line !== null).join('\n');
    writeFileSync(path.join(__dirname, 'contract.log'), log, 'utf8');
    process.stdout.write(log);
    process.exitCode = exit;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
} else {
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname !== '127.0.0.1' && url.hostname !== '[::1]') {
      throw new Error('T03 test isolation blocks non-loopback fetch');
    }
    return nativeFetch(input, { ...options, redirect: 'error' });
  };
}
