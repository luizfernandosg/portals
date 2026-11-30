// npm run index:invented. Reads Certified by GET, as index:certified does, and looks for any published place or account name in this
// repository. The words stay in memory: it writes no file, and says where and what kind, never what. Run it before a landing.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readCertified } from '../../index/src/certified.mjs';
import { checkInvented } from './invented.mjs';

const json = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
try {
  if (process.argv.length > 2) throw new Error(`unknown argument: ${process.argv[2]}`);
  const { places, names, found } = await checkInvented({ root: fileURLToPath(new URL('../../', import.meta.url)), countries: json('../../index/countries.json'), fixtures: json('./fixtures/addresses.json'), read: readCertified });
  console.log(`looked for ${places} places and ${names} names: ${found.length} found`);
  for (const f of found) console.log(f);
  if (found.length) process.exitCode = 1;
} catch (err) { console.error(err.message); process.exitCode = 2; }
