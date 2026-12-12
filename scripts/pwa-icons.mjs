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
  // Four samples per pixel in the same coordinate system as pwa-icon.svg.
  const rgb=[0,0,0];
  for(const dx of [.25,.75]) for(const dy of [.25,.75]){
   const u=(x+dx)*56/size-8, v=(y+dy)*56/size-8;
   const radius=(u-20)**2+(v-21)**2;
   const mark=v>=21 ? radius>=49 && radius<=324
     : (u>=2 && u<=13 && v>=4) || (u>=27 && u<=38 && v>=42-u);
   const star=Math.sqrt(Math.abs(u-21))+Math.sqrt(Math.abs(v-9))<=3;
   const color=star?[243,237,255]:mark?[181,162,255]:[21,21,30];
   for(let i=0;i<3;i++)rgb[i]+=color[i]/4;
  }
  pixels.set(rgb,y*(size*3+1)+1+x*3);
 }
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
export function writePwaIcons(directory){for(const size of [180,192,512])writeFileSync(directory+'pwa-'+size+'.png',makeIcon(size));}
