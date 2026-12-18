#!/usr/bin/env node
const path = require('node:path');
const readline = require('node:readline/promises');
const {loadProject,selectSource} = require('../src/project.cjs');
const {runJest,failedAssertion} = require('../src/jest.cjs');
const {readText,relevantDiff,diagnose} = require('../src/groq.cjs');
const {validate,renderDiff,replaceIfCurrent} = require('../src/patch.cjs');

async function main(args) {
  if (args.some(arg => !['--help','--dry-run'].includes(arg))) throw Error('Unknown option. Run ai-fix --help.');
  if (args.includes('--help')) {
    console.log('Usage: ai-fix [--dry-run] [--help]\nRun local Jest and review one source repair.\n  --dry-run   Show the proposed diff without applying it.\n  --help      Show this help.');
    return 0;
  }
  const project = loadProject();
  const {root} = project;
  const initial = runJest(project);
  if (initial.passed) { console.log('All tests passed.'); return 0; }
  const {suite,assertion} = failedAssertion(initial.suites);
  const relative = name => path.relative(root,name).split(path.sep).join('/');
  const test = relative(suite.name);
  const source = selectSource(project,test,initial.suites.map(s => relative(s.name)));
  const original = readText(root,source);
  const proposal = validate(await diagnose(root,{
    test, source, testText:readText(root,test), sourceText:original,
    assertion:assertion.fullName.slice(0,512),
    failure:assertion.failureMessages[0].split(/\n\s+at /)[0].slice(0,4096),
    diff:relevantDiff(root,[test,source]),
  }),original);
  if (proposal.clarification) { console.log('Clarification needed\n' + proposal.clarification); return 1; }
  const {updated} = proposal;
  console.log(proposal.diagnosis);
  console.log(`Suggested edit: ${source}:${proposal.line}:${proposal.column}`);
  console.log(`Replace: ${JSON.stringify(proposal.before)}\nWith:    ${JSON.stringify(proposal.after)}`);
  console.log(renderDiff(source,original,updated));
  if (args.includes('--dry-run')) { console.log('Dry run. Source unchanged.'); return 1; }
  if (!process.stdin.isTTY || !process.stdout.isTTY) { console.log('Approval requires an interactive terminal. Source unchanged.'); return 1; }
  const terminal = readline.createInterface({input:process.stdin,output:process.stdout});
  try {
    const answer = await terminal.question('Apply this edit and rerun Jest? [y/N] ');
    if (!/^y(es)?$/i.test(answer.trim())) { console.log('Edit declined.'); return 1; }
  } finally {
    terminal.close();
  }
  replaceIfCurrent(root,source,original,updated);
  try {
    if (!runJest(project).passed) throw Error('Jest still fails.');
  } catch (error) {
    try { replaceIfCurrent(root,source,updated,original); }
    catch (restore) { throw Error(`${error.message} Automatic restoration could not be completed: ${restore.message}`); }
    throw Error(`${error.message} Restored the original source.`);
  }
  console.log('All tests passed.');
  return 0;
}

main(process.argv.slice(2)).then(code => {process.exitCode = code;}).catch(error => {
  console.error('AI Fix: ' + error.message);
  process.exitCode = 1;
});
