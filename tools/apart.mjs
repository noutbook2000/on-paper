// On a computer the words stand beside the plan. Burns every room of four homes at three window sizes and looks, with the words hidden, whether any paper lies where a word was.
import { start } from '../public/build.js';
import { add, house, launch, site, sleep } from './browser.mjs';

const url = await site();
let bad = 0;
let home = house();
let tall = add(add(add(start(), 'r1', [0, -5], 'hall'), 'r2', [0, -5], 'ours'), 'r2', [4, 0], 'kid');
let flat = add(add(add(start(), 'r1', [0, -5], 'living'), 'r1', [-5, 0], 'bath'), 'r2', [-5, 0], 'kitchen');
flat = add(flat, 'r1', [5, 0], 'hall');
flat = add(add(flat, 'r5', [0, -5], 'ours'), 'r5', [5, 0], 'kid');
const SIZES = [
    [1440, 810],
    [1920, 1000],
    [1024, 700],
  ],
  worst = [];
await Promise.all(
  [
    ['sample', null],
    ['house', home],
    ['tall', tall],
    ['flat', flat],
  ].map(async ([how, plan], i) => {
    const pg = await launch(`a${i}`, 9621 + i, { w: 1440, h: 810, dpr: 1 });
    try {
      await pg.send('Page.navigate', { url });
      await sleep(800);
      if (plan) {
        await pg.eval(
          `localStorage.setItem('on-paper.home', ${JSON.stringify(JSON.stringify({ ...plan, asked: true }))})`,
        );
        await pg.send('Page.navigate', { url });
        await sleep(800);
        await pg.eval(
          `[...document.querySelectorAll('main button')].find(b=>b.textContent==='Burn my home').click()`,
        );
        await sleep(300);
      }
      const ids = await pg.eval('paper.home.rooms.map(r=>r.id)');
      for (const [w, h] of SIZES) {
        await pg.send('Emulation.setDeviceMetricsOverride', {
          width: w,
          height: h,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await sleep(300);
        for (const id of ids) {
          await pg.eval(`paper.burn(${JSON.stringify(id)})`);
          await sleep(1500);
          const rects = await pg.eval(
            `(()=>{const out=[];for(const id of ['say','who','acts']){const it=document.createTreeWalker(document.getElementById(id),NodeFilter.SHOW_TEXT);let n;while(n=it.nextNode()){const r=document.createRange();r.selectNodeContents(n);for(const b of r.getClientRects())if(b.width>1)out.push([id,b.left,b.top,b.width,b.height,n.textContent])}}document.querySelector('main').style.visibility='hidden';return out})()`,
          );
          await sleep(60);
          const shot = (await pg.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 })).data;
          await pg.eval(`document.querySelector('main').style.visibility=''`);
          const hit = await pg.eval(
            `(async()=>{const i=new Image();i.src='data:image/jpeg;base64,${shot}';await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(i,0,0);const paper=(a,b,w,h)=>{const d=x.getImageData(a,b,w,h).data;let n=0;for(let k=0;k<d.length;k+=4)if(d[k+2]>185&&d[k+1]>105)n++;return n};const R=${JSON.stringify(rects)};let edge=innerWidth;const top=Math.max(0,Math.min(...R.map(r=>r[2]))|0),bottom=Math.min(innerHeight,Math.max(...R.map(r=>r[2]+r[4]))|0),all=x.getImageData(0,top,innerWidth,bottom-top),W=all.width;for(let y=0;y<all.height;y+=3)for(let k=0;k<edge;k++){const o=(y*W+k)*4;if(all.data[o+2]>185&&all.data[o+1]>105)edge=k}return {edge,right:Math.max(...R.map(r=>r[1]+r[3])),hits:R.map(r=>[r[0],paper(Math.max(0,r[1]|0),Math.max(0,r[2]|0),Math.max(1,r[3]|0),Math.max(1,r[4]|0)),r[5]]).filter(r=>r[1]>12)}})()`,
          );
          worst.push([+((hit.edge / w) * 100).toFixed(1), +((hit.right / w) * 100).toFixed(1), how, w, id]);
          if (hit.hits.length) {
            bad++;
            console.log('OVERLAPS', how, w, id, JSON.stringify(hit.hits));
          }
        }
      }
    } catch (x) {
      bad++;
      console.log(how, 'CRASH', x.message);
    }
    pg.close();
  }),
);
console.log(
  'checked',
  worst.length,
  '| left edge of the sheet, % of the width:',
  JSON.stringify([...worst].sort((a, b) => a[0] - b[0]).slice(0, 5)),
  '| right edge of the words:',
  JSON.stringify([...worst].sort((a, b) => b[1] - a[1]).slice(0, 4)),
);
process.exit(bad ? 1 : 0);
