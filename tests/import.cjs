'use strict';
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/../src/index.html','utf8');
const js=fs.readFileSync(__dirname+'/../src/app.js','utf8');
const native=html.match(/<input[^>]+id="file"[^>]+>/)[0];
assert.match(native,/type="file"/);
assert.match(native,/accept="image\/\*"/);
assert.doesNotMatch(native,/hidden|disabled|display:\s*none/i);
assert.doesNotMatch(js,/\$\('file'\)\.click/);
const scope={};
vm.runInNewContext(js.slice(js.indexOf('function checkImageFile('), js.indexOf('async function loadFile(')),scope);
for (const [type,name] of [['image/heic','iPhone.heic'],['image/heif','IMG.heif'],['image/jpeg','test.jpg'],['image/jpg','test.jpeg'],['image/png',''],['image/bmp','test.bmp'],['image/webp','test.webp'],['','IMG_1000.HEIC'],['application/octet-stream','a.jpg']]){
  assert.doesNotThrow(()=>scope.checkImageFile({type,name,size:128}));
}
for (const [type,name,size] of [['image/svg+xml','logo.svg',800],['application/pdf','drawing.pdf',500],['','unknown',500],['image/png','x.png',0],['image/png','huge.png',51*1024*1024]]){
  assert.throws(()=>scope.checkImageFile({type,name,size}));
}
console.log('Direct file input and image selection checks passed. Decoding depends on the browser.');
