/* استخراج دوال/متغيرات من index.html عشان الاختبارات تشتغل على نفس الكود المنشور.
   بنقرا الملف، بنلاقي اسم الدالة، وبنقطع من عندها لحد ما الأقواس تتقفل —
   مع تخطي النصوص والتعليقات والتعبيرات النمطية عشان الأقواس جواها ما تلخبطش العد. */
'use strict';
const fs = require('fs');
const path = require('path');

const APP = path.join(__dirname, '..', 'index.html');

function readApp() { return fs.readFileSync(APP, 'utf8'); }

function skipString(src, i) {
  const q = src[i];
  i++;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') { i += 2; continue; }
    if (c === q) return i + 1;
    i++;
  }
  throw new Error('unterminated string');
}

function skipRegex(src, i) {
  i++;
  let inClass = false;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) { i++; break; }
    else if (c === '\n') break;
    i++;
  }
  while (i < src.length && /[a-z]/i.test(src[i])) i++;
  return i;
}

function prevSignificant(src, i) {
  let j = i - 1;
  while (j >= 0 && /\s/.test(src[j])) j--;
  return j >= 0 ? src[j] : '';
}

function balanced(src, start, open, close) {
  let depth = 0;
  let i = start;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (c === '"' || c === "'" || c === '`') { i = skipString(src, i); continue; }
    if (c === '/' && /[(:,=:[!&|?{};+\-*%<>~^]|^$/.test(prevSignificant(src, i))) { i = skipRegex(src, i); continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return src.slice(start, i + 1); }
    i++;
  }
  throw new Error('unbalanced block from offset ' + start);
}

function fnSource(src, name) {
  const re = new RegExp('function\\s+' + name + '\\s*\\(', 'g');
  const m = re.exec(src);
  if (!m) throw new Error('function not found: ' + name);
  const brace = src.indexOf('{', m.index);
  return balanced(src, m.index, '{', '}');
}

function varSource(src, name) {
  /* المتغير ممكن يكون في سطر فيه كذا متغير: var A = 1, B = 2; */
  let m = new RegExp('var\\s+' + name + '\\s*=', 'g').exec(src);
  let single = true;
  if (!m) { m = new RegExp('[,;]\\s*' + name + '\\s*=', 'g').exec(src); single = false; }
  if (!m) throw new Error('var not found: ' + name);
  const eq = src.indexOf('=', m.index);
  const first = src.slice(eq + 1).match(/\S/);
  if (!first) throw new Error('empty var: ' + name);
  const at = eq + 1 + src.slice(eq + 1).indexOf(first[0]);
  if (first[0] === '[') return src.slice(m.index, balanced(src, at, '[', ']').length + at) + ';';
  if (first[0] === '{') return src.slice(m.index, balanced(src, at, '{', '}').length + at) + ';';
  let i = at, depth = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { i = skipString(src, i); continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (depth === 0 && (c === ';' || c === '\n')) break;
    else if (depth === 0 && c === ',' && !single) break;
    i++;
  }
  return 'var ' + name + ' = ' + src.slice(at, i) + ';';
}

/* بيبني دالة بترجع المصدر المطلوب، مع تحقق إنه كود سليم */
function bundle(names, vars) {
  const src = readApp();
  const parts = [];
  (vars || []).forEach((v) => parts.push(varSource(src, v)));
  (names || []).forEach((f) => parts.push(fnSource(src, f)));
  const code = parts.join('\n');
  // تحقق: الكود لازم يتفسّر
  // eslint-disable-next-line no-new-func
  new Function(code);
  return code;
}

module.exports = { readApp, fnSource, varSource, bundle };
