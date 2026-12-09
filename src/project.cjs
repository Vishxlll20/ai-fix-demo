const fs = require('node:fs');
const path = require('node:path');

const extensions = ['js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'cts', 'tsx'];
const implementation = /\.(?:[cm]?[jt]s|[jt]sx)$/i;
const reserved = /(?:^|[./_-])(?:config(?:uration)?|jest|babel|webpack|vite|eslint|prettier|rollup|gulpfile|gruntfile|secrets?|credentials?|passwords?|tokens?|private[-_]?keys?)(?:[./_-]|$)/i;
const testName = /(?:^|[./_-])(?:__tests__|__mocks__|__fixtures__|tests?|specs?|fixtures?|mocks?|setupTests|testSetup)(?:[./_-]|$)/i;

function checkedPath(root, name) {
  if (typeof name !== 'string' || !name || path.isAbsolute(name) ||
      /[\\:\x00-\x1f\x7f]/.test(name) ||
      name.split('/').some(part => !part || part.startsWith('.') || part.toLowerCase() === 'node_modules' ||
        /[. ]$|^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
    throw new Error('Use a project-relative path without hidden, dependency, or traversal components.');
  }
  const full = path.join(root, name);
  if (fs.realpathSync(full) !== full || !fs.statSync(full).isFile()) {
    throw new Error(`Expected a regular, non-symlink project file at ${name}.`);
  }
  return full;
}

function loadProject() {
  const root = fs.realpathSync(process.cwd());
  let config = {};
  try {
    if (fs.existsSync(path.join(root, 'ai-fix.config.json'))) {
      config = JSON.parse(fs.readFileSync(checkedPath(root, 'ai-fix.config.json'), 'utf8'));
    }
    if (!config || typeof config !== 'object' || Array.isArray(config) ||
        Object.keys(config).some(key => !['jestConfig','mappings'].includes(key))) throw Error('Unknown option or invalid object.');
    const jestConfig = config.jestConfig === undefined ? undefined : checkedPath(root, config.jestConfig);
    const mappings = config.mappings === undefined ? {} : config.mappings;
    if (!mappings || typeof mappings !== 'object' || Array.isArray(mappings)) throw Error('mappings must be an object.');
    for (const [test, source] of Object.entries(mappings)) {
      checkedPath(root, test);
      checkedPath(root, source);
      if (!implementation.test(test) || reserved.test(test)) throw Error('Expected a JavaScript or TypeScript test file.');
      validateSource(source, [test], config.jestConfig);
    }
    return {root, jestConfig, mappings};
  } catch (error) {
    throw new Error(`Invalid ai-fix.config.json: ${error.message}`);
  }
}

function validateSource(file, suites, config) {
  if (!implementation.test(file) || /\.d\.[cm]?ts$/i.test(file) || reserved.test(file) || testName.test(file) || suites.includes(file) || file === config) {
    throw Error('The eligible source must be a JavaScript or TypeScript implementation file outside tests and configuration.');
  }
}

function selectSource(project, test, suites) {
  const { root, mappings } = project;
  checkedPath(root, test);
  if (!implementation.test(test) || reserved.test(test)) throw Error('Expected a JavaScript or TypeScript test file without sensitive or configuration names.');
  let source = Object.hasOwn(mappings, test) ? mappings[test] : undefined;
  if (!source) {
    const parsed = path.posix.parse(test);
    const inTests = path.posix.basename(parsed.dir) === '__tests__';
    const base = parsed.name.replace(/\.(test|spec)$/, '');
    const directory = inTests ? path.posix.dirname(parsed.dir) : parsed.dir;
    const candidates = (inTests || base !== parsed.name ? extensions : [])
      .map(ext => path.posix.join(directory, base + '.' + ext))
      .filter(file => fs.existsSync(path.join(root, file)));
    if (candidates.length !== 1) throw Error(`Cannot identify one source for ${test}. Set mappings["${test}"] in ai-fix.config.json.`);
    [source] = candidates;
  }
  validateSource(source, suites, project.jestConfig && path.relative(root, project.jestConfig).split(path.sep).join('/'));
  checkedPath(root, source);
  return source;
}

module.exports = { loadProject, checkedPath, selectSource };
