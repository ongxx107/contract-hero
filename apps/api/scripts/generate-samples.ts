/**
 * Writes sample PDFs to /samples, one per case the UI handles, for trying the app by hand.
 * Run with `npm run samples` (plain Node, no build step).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildPdf, FRENCH_PAGE, GERMAN_CONTRACT } from '../test/pdf-factory.ts';

const outDir = join(import.meta.dirname, '..', '..', '..', 'samples');

const germanContract = await buildPdf(GERMAN_CONTRACT);

const samples: Record<string, Buffer> = {
  '1-contract-german.pdf': germanContract,
  '2-contract-with-scanned-page.pdf': await buildPdf([...GERMAN_CONTRACT, null, FRENCH_PAGE]),
  '3-scan-only.pdf': await buildPdf([null, null]),
  '4-password-protected.pdf': await buildPdf(GERMAN_CONTRACT, {
    userPassword: 'secret',
    ownerPassword: 'owner-secret',
  }),
  '5-damaged.pdf': germanContract.subarray(0, Math.floor(germanContract.length / 3)),
  '6-not-really-a.pdf': Buffer.from('Just a text file with a .pdf extension.\n'),
};

await mkdir(outDir, { recursive: true });
for (const [name, data] of Object.entries(samples)) {
  await writeFile(join(outDir, name), data);
  console.log(`samples/${name} (${data.length} bytes)`);
}
