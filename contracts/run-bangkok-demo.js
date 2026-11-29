const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { copyFileSync, mkdtempSync, rmSync } = require('node:fs');
const { createServer } = require('./mock-server');

// Port 8082 is forwarded as port 8080 on the Android demo emulator.
const port = Number(process.env.PORT ?? 8082);
const fixture = join(__dirname, '..', 'docs', 'entities', 'database-script', 'demo', 'catalogue.db');
let jobDbFile = process.env.JOB_DB_FILE;
let workingDirectory;
const cleanUp = () => {
  if (workingDirectory) rmSync(workingDirectory, { recursive: true, force: true });
};
let server;
try {
  if (!jobDbFile) {
    workingDirectory = mkdtempSync(join(tmpdir(), 'money-bangkok-demo-'));
    jobDbFile = join(workingDirectory, 'catalogue.db');
    copyFileSync(fixture, jobDbFile);
  }
  server = createServer({
    jobDbFile,
    opportunitySearchCatalogue: 'sqlite',
    appMode: 'demo',
    demo: true,
    live: false,
    dataFile: '',
    aiLogFile: '',
    moreMock: false,
    demoJobRefresh: false,
    autoJobSync: false,
    aiOptions: { baseUrl: '', apiKey: '' }
  });
} catch (error) {
  cleanUp();
  console.error(error.message);
  process.exit(1);
}
server.once('close', cleanUp);
server.once('error', error => {
  console.error(error.message);
  process.exitCode = 1;
  server.close();
});
process.once('SIGINT', () => server.close());
process.once('SIGTERM', () => server.close());

server.listen(port, '127.0.0.1', () => {
  console.log('Bangkok DEMO / MOCK API on http://127.0.0.1:' + server.address().port);
});
