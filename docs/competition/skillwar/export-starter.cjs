const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { dirname, join, resolve, relative, isAbsolute, sep } = require('node:path');
const manifest = require('./starter-manifest.json');

const source = resolve(__dirname, '../../..');
const optional = { '--with-reference-data': ['reference-data'], '--with-mock-inputs': ['mock-inputs'],
  '--event-kit': ['reference-data', 'mock-inputs', 'event-scaffold', 'kiro-aidlc'] };
const usage = 'node docs/competition/skillwar/export-starter.cjs <new-directory> [--event-kit | --with-reference-data --with-mock-inputs]';

function run([destination, ...flags]) {
  if (!destination || destination.startsWith('--') || flags.some(flag => !Object.hasOwn(optional, flag))) {
    throw new Error(usage);
  }
  const output = resolve(destination);
  const relativeOutput = relative(source, output);
  if (!relativeOutput || (!isAbsolute(relativeOutput) && relativeOutput !== '..' && !relativeOutput.startsWith('..' + sep))) {
    throw new Error('The new directory must be outside the preparation repository.');
  }

  const groups = ['blueprint', ...new Set(flags.flatMap(flag => optional[flag]))];
  const entries = new Map();
  const safePath = path => typeof path === 'string' && !isAbsolute(path) && !path.includes('\\') && !path.includes(':') &&
    !path.split('/').some(part => !part || ['.', '..', '.git'].includes(part.toLowerCase()));
  for (const group of groups) {
    const { paths, frameworkManifest } = manifest.groups[group];
    let frameworkPaths = [];
    if (frameworkManifest) {
      if (!safePath(frameworkManifest)) throw new Error('Invalid AI-DLC framework manifest path');
      const framework = JSON.parse(readFileSync(join(source, frameworkManifest), 'utf8'));
      if (framework.harnessDir !== '.kiro' || !framework.files) throw new Error('Invalid Kiro AI-DLC manifest');
      frameworkPaths = Object.keys(framework.files);
      if (frameworkPaths.some(path => !path.startsWith('.kiro/'))) throw new Error('AI-DLC files must be inside .kiro/');
    }
    for (const entry of [...paths, ...frameworkPaths]) {
      const { source: from, path } = typeof entry === 'string' ? { source: entry, path: entry } : entry;
      if (!safePath(from) || !safePath(path)) throw new Error(`Invalid manifest path in ${group}`);
      if (entries.has(path) && entries.get(path) !== from) throw new Error(`Conflicting sources for ${path}`);
      entries.set(path, from);
    }
  }
  const files = [...entries].map(([path, from]) => ({ path, from, content: readFileSync(join(source, from)) }));
  mkdirSync(output);
  const inventory = files.map(({ path, from, content }) => {
    const target = join(output, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, { flag: 'wx' });
    return { path, ...(from !== path ? { source: from } : {}), sha256: createHash('sha256').update(content).digest('hex') };
  });
  writeFileSync(join(output, 'STARTER-INVENTORY.json'), JSON.stringify({
    baseline: manifest.baseline,
    groups,
    files: inventory,
  }, null, 2) + '\n', { flag: 'wx' });
  console.log(`Wrote ${files.length} files and STARTER-INVENTORY.json to ${output}`);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
