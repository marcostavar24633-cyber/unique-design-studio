import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
function chunk(type,data){
 const name=Buffer.from(type), body=Buffer.concat([name,data]);let crc=0xffffffff;
 for(const byte of body){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 const head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([head,body,tail]);
}
export function makeIcon(size){
 const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=2;
 const pixels=Buffer.alloc(size*(size*3+1));
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const a=Math.abs((x+.5)/size-.5),b=Math.abs((y+.5)/size-.5);
  const white=(a/.32+b/.075<=1)||(a/.075+b/.32<=1);
  const offset=y*(size*3+1)+1+x*3;pixels.set(white?[255,255,255]:[17,24,39],offset);
 }
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
export function writePwaIcons(directory){for(const size of [180,192,512])writeFileSync(directory+'pwa-'+size+'.png',makeIcon(size));}
