// Private image stream: slot, edition index, frame index, HUD size (four uint32 LE), then 384x467 RGBA.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const bytes = fs.readFileSync(path.join(__dirname, 'ocr-grow68.html'));
assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),
  'c59db34486d7f02bacedbfe196f8711f6ae09c56ef83b7b5108a6796980262a4');
const html = bytes.toString('utf8');
const inspect = Function('rgba', 'radius', 'runGameVersion', `
  const w=384, h=467, window={}, out={}, runStrategy='grow-23', timing={capture(){}};
  const ctx={drawImage(){}, getImageData(){return {width:w,height:h,data:rgba}}};
  ` + html.slice(html.indexOf('function isPlayerComponent('), html.indexOf('let totals46=')) + `
  const source={width:w,height:h,clientWidth:w,clientHeight:h,ownerDocument:{
    defaultView:{devicePixelRatio:1,matchMedia(){return {matches:true}}}}};
  return readImage(source,radius,10).objects.filter(o=>o.selfOutline68);
`);

function read(buffer) {
  let offset = 0;
  while (offset < buffer.length) {
    const count = fs.readSync(0, buffer, offset, buffer.length-offset);
    if (count === 0) {
      assert.equal(offset, 0, 'Incomplete frame');
      return false;
    }
    offset += count;
  }
  return true;
}

const header = Buffer.alloc(16), rgba = Buffer.alloc(384*467*4);
while (read(header)) {
  const slot=header.readUInt32LE(0), edition=header.readUInt32LE(4) ? 'v2.22' : 'v2.13';
  const index=header.readUInt32LE(8), radius=header.readUInt32LE(12);
  assert(read(rgba));
  const hits=inspect(rgba,radius,edition).map(o=>({x:o.x,y:o.y,r:o.r}));
  if (hits.length) console.log(JSON.stringify({slot,index,hits}));
}
