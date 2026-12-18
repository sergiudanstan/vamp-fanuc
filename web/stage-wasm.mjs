import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const source = resolve(process.argv[2] ?? '../build-wasm/wasm');
const destination = new URL('./public/wasm/', import.meta.url);
await mkdir(destination, { recursive: true });
for (const name of ['lrmate200id_wasm.js', 'lrmate200id_wasm.wasm']) {
  await copyFile(resolve(source, name), new URL(name, destination));
}
