import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
let failed = false;
for (const bin of ['ffmpeg','ffprobe']) {
  try { const {stdout}=await run(bin,['-version']); console.log(`OK ${bin}: ${stdout.split('\n')[0]}`); }
  catch (e) { failed=true; console.error(`AUSENTE ${bin}: ${e.code||e.message}`); }
}
if (failed) { console.error('Instale com: sudo apt-get update && sudo apt-get install -y ffmpeg'); process.exitCode=1; }
