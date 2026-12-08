const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {checkedPath} = require('./project.cjs');

function keysAre(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value,k));
}

function safeText(value) {
  return typeof value === 'string' && value.length <= 32768 &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]|\r(?!\n)/u.test(value) && value.isWellFormed();
}

function validate(proposal, original) {
  if (keysAre(proposal,['clarification']) && safeText(proposal.clarification) && proposal.clarification.trim()) return proposal;
  if (!keysAre(proposal,['diagnosis','edit']) || !safeText(proposal.diagnosis) || !proposal.diagnosis.trim() ||
      !keysAre(proposal.edit,['before','after'])) throw Error('Invalid proposal. Expected one source replacement or clarification, without paths or commands.');
  let {before,after} = proposal.edit;
  if (!safeText(before) || !safeText(after) || !before || before === after) throw Error('Invalid replacement text.');
  // Model responses often use LF even when a Windows checkout uses CRLF.
  if (original.includes('\r\n') && !/(?<!\r)\n/.test(original)) {
    before = before.replace(/\r?\n/g, '\r\n');
    after = after.replace(/\r?\n/g, '\r\n');
    if (before === after) throw Error('The proposed edit has no effect.');
  }
  const index = original.indexOf(before);
  if (index < 0 || index !== original.lastIndexOf(before)) throw Error('Replacement must match exactly one source location.');
  const updated = original.slice(0,index) + after + original.slice(index + before.length);
  const line = original.slice(0, index).split('\n').length;
  const column = index - original.slice(0, index).lastIndexOf('\n');
  return {diagnosis: proposal.diagnosis, updated, before, after, line, column};
}

function renderDiff(file, original, updated) {
  const lines = text => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const a = lines(original), b = lines(updated);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA-1] === b[endB-1]) { endA--; endB--; }
  const hunk = [`--- a/${file}`, `+++ b/${file}`, `@@ -${start + Number(endA > start)},${endA-start} +${start + Number(endB > start)},${endB-start} @@`];
  for (const [prefix,changed] of [['-',a.slice(start,endA)],['+',b.slice(start,endB)]]) {
    for (const line of changed) {
      if (!safeText(line)) throw Error('Source contains characters that cannot be previewed safely.');
      hunk.push(prefix + line.replace(/\n$/, '').replace(/\r$/, '\\r'));
      if (!line.endsWith('\n')) hunk.push('\\ No newline at end of file');
    }
  }
  return hunk.join('\n');
}

function replaceIfCurrent(root, file, expected, next) {
  const target = checkedPath(root, file);
  const temp = path.join(path.dirname(target), '.ai-fix-' + randomUUID());
  try {
    const mode = fs.statSync(target).mode & 0o777;
    fs.writeFileSync(temp, next, {flag:'wx', mode:0o600});
    fs.chmodSync(temp,mode);
    if (!fs.readFileSync(checkedPath(root,file)).equals(Buffer.from(expected))) throw Error(`${file} changed. Preserving current contents.`);
    fs.renameSync(temp,target);
  } finally {
    fs.rmSync(temp,{force:true});
  }
}

module.exports = {validate, renderDiff, replaceIfCurrent};
