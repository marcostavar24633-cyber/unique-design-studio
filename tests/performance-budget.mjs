// Budgets apply to reproducible CI fixtures, never to the user's HTML export.
// Raw UTF-8 bytes are diagnostic. Gzip is a reproducible transport proxy;
// actual transfer encoding and execution are checked separately in Chromium.
import { gzipSync } from 'node:zlib';
const KiB=1024;
export const FIXTURE_BUDGET=Object.freeze({
  transfer:48*KiB, style:24*KiB, script:16*KiB,
});
export const LAB_BUDGET=Object.freeze({
  // Cold local run with synthetic assets; engineering red lines, not field CWV.
  lcpMs:4000, cls:.25, blockingMs:1000, interactionMs:500, loadMs:6000
});
const gzipBytes=s=>gzipSync(s).byteLength;
export function measureExport(html){
 const styles=[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n');
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(m=>! /\btype\s*=\s*["']application\/(?:ld\+)?json["']/i.test(m[1])).map(m=>m[2]).join('\n');
 return {utf8:Buffer.byteLength(html),transfer:gzipBytes(html),style:gzipBytes(styles),script:gzipBytes(scripts)};
}
export function budgetFindings(metrics,budget=FIXTURE_BUDGET){
 return Object.entries(budget).filter(([key,max])=>!Number.isFinite(metrics[key])||metrics[key]<0||metrics[key]>max)
 .map(([key,max])=>({key,actual:metrics[key],max}));
}
export function labFindings(samples){
 const findings=[];
 // Fail closed on absent measurements: never turn missing data into a zero.
 for(const [key,max] of Object.entries(LAB_BUDGET)){
  const values=samples.map(s=>s[key]);
  if(values.length!==3||values.some(v=>!Number.isFinite(v)||v<0))findings.push({key,reason:'missing measurement'});
  else {const actual=[...values].sort((a,b)=>a-b)[1];if(actual>max)findings.push({key,actual,max});}
 }
 return findings;
}
