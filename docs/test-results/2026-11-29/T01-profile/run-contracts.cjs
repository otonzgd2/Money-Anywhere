const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

if (require.main !== module) {
  // Contract fixtures may use HTTP, but all actual requests must stay on loopback.
  const originalFetch = global.fetch;
  global.fetch = (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      return Promise.reject(new Error('T01 rejects fetch outside loopback'));
    }
    return originalFetch(input, options);
  };
} else {
  const contracts = path.resolve(__dirname, '../../../../contracts');
  const temp = fs.mkdtempSync(path.join(__dirname, 'contract-temp-'));
  const env = Object.fromEntries(
    ['Path', 'SystemRoot', 'WINDIR', 'ComSpec'].map(key => [key, process.env[key]]),
  );
  Object.assign(env, { TEMP: temp, TMP: temp, TMPDIR: temp });
  const suites = [
    ['contract.log', [['validate-config.js'], ['validate-contracts.js'], ['test-contract.js']]],
    ['manual-profile.log', [[
      '--test', '--test-name-pattern', 'MAN-(0[1-9]|1[0-2]|2[1-5]|3[0-3])',
      'test-thang-rot-manual.js',
    ]]],
  ];
  try {
    for (const [filename, commands] of suites) {
      const log = fs.openSync(path.join(__dirname, filename), 'w');
      try {
        fs.writeSync(log, `Node ${process.version}\n`);
        for (const args of commands) {
          const commandArgs = args.map(arg => /[|() ]/.test(arg) ? `"${arg}"` : arg);
          fs.writeSync(log, `\n> node --require "${__filename}" ${commandArgs.join(' ')}\n`);
          const result = spawnSync(process.execPath, ['--require', __filename, ...args], {
            cwd: contracts, env, stdio: ['ignore', log, log], timeout: 90_000,
          });
          fs.writeSync(log, `exit=${result.status}${result.error ? ` (${result.error.code})` : ''}\n`);
          if (result.status !== 0) process.exitCode = 1;
        }
      } finally {
        fs.closeSync(log);
      }
    }
  } finally {
    // Node owns the random temp directory created immediately above.
    if (path.dirname(path.resolve(temp)) === path.resolve(__dirname)) {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  }
}
