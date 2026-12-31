// Fails if a production build carries anything from src/dev/, the sample data for development.
// npm runs it after `npm run build` (postbuild). The lint rule in eslint.config.js catches a
// direct import of a fixture earlier; this looks at the result, so it also catches a detour
// through another file, or a production build that uses environment.ts.
//
// It reads browser-stats.json, in which the build lists the source files behind every output
// ("statsJson" in angular.json, production only). That file lies beside browser/, so it is not
// deployed.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const statsFile = 'dist/dnd-app/browser-stats.json';

function fail(message) {
  console.error(`check-no-sample-data: ${message}`);
  process.exit(1);
}

let outputs;
try {
  outputs = JSON.parse(readFileSync(resolve(root, statsFile), 'utf8')).outputs;
} catch (error) {
  fail(
    `cannot read ${statsFile} (${error.message}). Only a production build writes it; ` +
      'for a development build run `npx ng build --configuration development`.',
  );
}

const sources = Object.entries(outputs ?? {}).flatMap(([output, { inputs }]) =>
  Object.keys(inputs ?? {}).map((source) => ({ output, source })),
);

// If the app itself is not in the list, the format has changed and the check would see nothing.
if (!sources.some(({ source }) => source === 'src/main.ts')) {
  fail(`${statsFile} does not list src/main.ts, so it cannot tell what is in the build.`);
}

const samples = sources.filter(({ source }) => source.startsWith('src/dev/'));
if (samples.length > 0) {
  const list = samples.map(({ output, source }) => `  ${source} in ${output}`).join('\n');
  fail(`the production build carries sample data:\n${list}`);
}

console.log('check-no-sample-data: no sample data in the production build');
