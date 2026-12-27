import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { crc32, deflateSync } from 'node:zlib';

export class HttpError extends Error {
  constructor(status,message) { super(message); this.status=status; }
}
export function check(condition,status,message) {
  if (!condition) throw new HttpError(status,message);
}
export const digest = value => createHash('sha256').update(value).digest('hex');
export const token = () => randomBytes(32).toString('hex');
const derive = promisify(scrypt);
export async function passwordHash(password,salt=randomBytes(16).toString('hex')) {
  const key = await derive(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024});
  return salt + '.' + key.toString('hex');
}
export async function verifyPassword(password,stored) {
  const [salt] = stored.split('.');
  return timingSafeEqual(Buffer.from(await passwordHash(password,salt)),Buffer.from(stored));
}
// Store exactly 96×96 RGB pixels. The server generates a clean PNG with no upload metadata.
export const avatarSize = 96;
export function avatarPng(pixels) {
  function chunk(type, data) {
    const payload = Buffer.concat([Buffer.from(type),data]);
    const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
    length.writeUInt32BE(data.length); checksum.writeUInt32BE(crc32(payload));
    return Buffer.concat([length,payload,checksum]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(avatarSize,0); header.writeUInt32BE(avatarSize,4);
  header[8]=8; header[9]=2;
  const stride=avatarSize*3, filtered=Buffer.alloc((stride+1)*avatarSize);
  const bytes=Buffer.from(pixels);
  for (let y=0;y<avatarSize;y++) bytes.copy(filtered,y*(stride+1)+1,y*stride,(y+1)*stride);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(filtered)),chunk('IEND',Buffer.alloc(0))]);
}
