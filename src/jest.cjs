const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function runJest({root, jestConfig}) {
  let binary;
  try {
    const manifest = require.resolve('jest/package.json', { paths: [root] });
    binary = path.resolve(path.dirname(manifest), require(manifest).bin.jest ?? require(manifest).bin);
  } catch {
    throw Error('Cannot locate project Jest. Install it with npm install --save-dev jest.');
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-fix-jest-'));
  try {
    const report = path.join(temp, 'results.json');
    const args = [binary, '--runInBand', '--no-watch', '--ci', '--no-color', '--json', '--outputFile', report];
    if (jestConfig) args.push('--config', jestConfig);
    const env = {...process.env};
    delete env.GROQ_API_KEY;
    const run = spawnSync(process.execPath, args, {cwd: root, env, stdio: ['ignore','inherit','inherit']});
    if (run.error) throw run.error;
    if (!fs.existsSync(report)) throw Error('Jest produced no results. Check its configuration and diagnostics above.');
    const results = JSON.parse(fs.readFileSync(report, 'utf8'));
    return {passed: run.status === 0 && results.success === true, suites: results.testResults};
  } finally {
    fs.rmSync(temp, {recursive: true, force: true});
  }
}

function failedAssertion(suites) {
  for (const suite of suites.filter(s => s.status === 'failed').sort((a,b) => a.name.localeCompare(b.name))) {
    const assertion = suite.assertionResults.find(a => a.status === 'failed' && a.failureMessages?.some(Boolean));
    if (assertion) return {suite, assertion};
  }
  throw Error('Jest failed without a usable failed assertion. Resolve suite loading, setup, or configuration errors first.');
}

module.exports = {runJest, failedAssertion};
