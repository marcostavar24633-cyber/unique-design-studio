// Portable ZIP (STORE), no dependencies or network access.
const encoder = new TextEncoder();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
export function createSiteZip(files) {
  const entries = Object.entries(files || {});
  if (!entries.length || entries.length > 500) throw new TypeError('Invalid ZIP entry count');
  const chunks = [], directory = [];
  let offset = 0, centralSize = 0;
  for (const [name, value] of entries) {
    if (!/^[a-zA-Z0-9._/-]+$/.test(name) || name.length > 240 || name.split('/').some(p => !p || p === '.' || p === '..')) throw new TypeError('Unsafe ZIP path');
    if (typeof value !== 'string' && !(value instanceof Uint8Array)) throw new TypeError('Invalid ZIP content');
    const data = typeof value === 'string' ? encoder.encode(value) : value;
    const filename = encoder.encode(name);
    if (offset + centralSize + data.length + 30 + 46 + 2 * filename.length + 22 > 64 * 1024 * 1024) throw new RangeError('ZIP exceeds 64 MiB');
    const crc = crc32(data);
    const local = new Uint8Array(30 + filename.length), l = new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true); l.setUint16(4,20,true); l.setUint16(12,33,true);
    l.setUint32(14,crc,true); l.setUint32(18,data.length,true); l.setUint32(22,data.length,true); l.setUint16(26,filename.length,true);
    local.set(filename,30);
    const central = new Uint8Array(46 + filename.length), c = new DataView(central.buffer);
    c.setUint32(0,0x02014b50,true); c.setUint16(4,20,true); c.setUint16(6,20,true); c.setUint16(14,33,true);
    c.setUint32(16,crc,true); c.setUint32(20,data.length,true); c.setUint32(24,data.length,true); c.setUint16(28,filename.length,true); c.setUint32(42,offset,true);
    central.set(filename,46);
    chunks.push(local,data); directory.push(central);
    offset += local.length + data.length; centralSize += central.length;
  }
  const end = new Uint8Array(22), e = new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true); e.setUint16(8,entries.length,true); e.setUint16(10,entries.length,true); e.setUint32(12,centralSize,true); e.setUint32(16,offset,true);
  const output = new Uint8Array(offset + centralSize + end.length);
  let cursor = 0;
  for (const chunk of [...chunks,...directory,end]) { output.set(chunk,cursor); cursor += chunk.length; }
  return output;
}
