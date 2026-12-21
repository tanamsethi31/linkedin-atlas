import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes, hkdfSync, createCipheriv, createHash } from 'node:crypto';

// All secret material stays outside public/ and out of Git.
const credentials = '../Atlas-login.txt';
const snapshot = readFileSync('../Atlas-private.json');
if (createHash('sha256').update(snapshot).digest('hex') !== 'c6afecba25e3245e103e442d8894cf2f34eca74dcdf37d1d603e1e6545882873') throw Error('Unexpected snapshot');
if (!existsSync(credentials)) {
  const password = randomBytes(18).toString('base64url');
  writeFileSync(credentials, 'LinkedIn Atlas\nhttps://linkedin-atlas.networkatlas.workers.dev/\nUsername: atlas\nPassword: '+password+'\n', {mode:0o600, flag:'wx'});
}
const password = readFileSync(credentials,'utf8').match(/^Password: ([A-Za-z0-9_-]{24})$/m)?.[1];
if (!password) throw Error('Expected the original Atlas credential file');
const derive = purpose => Buffer.from(hkdfSync('sha256',password,'linkedin-atlas-v2',purpose,32));
const verifier = createHash('sha256').update(derive('login')).digest('hex');
const iv = randomBytes(12);
const cipher = createCipheriv('aes-256-gcm',derive('snapshot'),iv);
const blob = Buffer.concat([iv,cipher.update(snapshot),cipher.final(),cipher.getAuthTag()]);
writeFileSync('vault.generated.js','export default '+JSON.stringify({verifier,blob:blob.toString('base64')})+';\n',{mode:0o600});
