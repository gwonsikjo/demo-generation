// PATCHNOTES.md 생성: index.html 의 PATCHES 에서 자동으로 만든다.  실행: node tools/patchnotes.js
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const js = html.match(/<script>([\s\S]*)<\/script>/)[1].replace('//__EXPORT__', 'return { patchMarkdown };');
const mock = () => new Proxy(function () {}, { get: (t, k) => (k === 'style' ? {} : k === 'classList' ? { add() {}, remove() {}, toggle() {} } : k === 'getBoundingClientRect' ? () => ({ left: 0, top: 0 }) : k === 'querySelectorAll' ? () => [] : k === Symbol.toPrimitive ? () => 0 : mock()), set: () => true, apply: () => mock() });
const api = new Function('document', 'window', 'performance', 'requestAnimationFrame', 'setTimeout', 'clearTimeout', js)(
  { getElementById: () => mock(), createElement: () => mock(), querySelectorAll: () => [] },
  { addEventListener() {}, innerWidth: 1280, innerHeight: 800 }, { now: () => 0 }, () => {}, setTimeout, clearTimeout);
fs.writeFileSync(path.join(__dirname, '..', 'PATCHNOTES.md'), api.patchMarkdown());
console.log('PATCHNOTES.md 갱신');
