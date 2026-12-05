"""Verify the installed tarball offline after npm ci (macOS/Linux, Python 3)."""
import json
import os
import pathlib
import pty
import select
import shutil
import subprocess
import tarfile
import tempfile
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]

def run(*args, cwd):
    subprocess.run(args, cwd=cwd, check=True)

def build_fixture(temp):
    consumer = temp / "consumer"
    consumer.mkdir()
    cache = str(temp / "npm-cache")
    run("npm", "pack", "--pack-destination", str(temp), "--cache", cache, cwd=ROOT)
    archive, = temp.glob("*.tgz")
    with tarfile.open(archive) as tar:
        assert set(tar.getnames()) == {"package/" + f for f in (
            "package.json", "README.md", "bin/ai-fix.cjs", "src/groq.cjs",
            "src/jest.cjs", "src/patch.cjs", "src/project.cjs")}
    # Supply the already-installed Jest dependency tree without registry access.
    shutil.copytree(ROOT / "node_modules", consumer / "node_modules", symlinks=True)
    lock = json.loads((ROOT / "package-lock.json").read_text())
    package = lock["packages"][""]
    lock["name"] = package["name"] = "billing-fixture"
    package.pop("bin", None)
    (consumer / "package.json").write_text(json.dumps(package))
    (consumer / "package-lock.json").write_text(json.dumps(lock))
    run("npm", "install", "--offline", "--no-audit", "--no-fund", "--ignore-scripts",
        "--save-dev", str(archive), "--cache", cache, cwd=consumer)
    for folder in ("lib/billing", "checks"):
        (consumer / folder).mkdir(parents=True)
    (consumer / "lib/billing/amount.js").write_text(
        "// Contract: amount returns the number 17.\nfunction amount() {\n  return 17;\n}\nmodule.exports = {amount};\n")
    (consumer / "checks/invoice.test.js").write_text(
        "const {amount} = require('../lib/billing/amount');\n"
        "test('amount is the number 17', () => expect(amount()).toBe(17));\n")
    (consumer / "custom-runner.cjs").write_text("module.exports = {testEnvironment:'node'};")
    (consumer / "ai-fix.config.json").write_text(json.dumps({
        "jestConfig": "custom-runner.cjs",
        "mappings": {"checks/invoice.test.js": "lib/billing/amount.js"}}))
    (consumer / "unrelated.js").write_text("// initial")
    run("git", "init", "-q", cwd=consumer)
    run("git", "add", "lib", "checks", "custom-runner.cjs", "ai-fix.config.json", "unrelated.js", cwd=consumer)
    run("git", "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
        "commit", "-qm", "baseline", cwd=consumer)
    (consumer / "unrelated.js").write_text("// UNRELATED_SENTINEL")
    return consumer

def verify():
    p=pathlib.Path('lib/billing/amount.js')
    good=p.read_bytes()
    bad=good.replace(b'return 17;',b'return "17";')
    binary='./node_modules/.bin/ai-fix'
    env={**os.environ,'NODE_OPTIONS':'--require='+str(ROOT / 'verification' / 'mock-groq.cjs'),'GROQ_API_KEY':'mock-verification-key'}
    def check(label,contains,code,content,options=(),answer=None,scenario='',mutate=False):
        e={**env,'SCENARIO':scenario}
        if answer is None:
            run=subprocess.run([binary,*options],input=b'y\n',stdout=subprocess.PIPE,stderr=subprocess.STDOUT,env=e,timeout=30)
            output=run.stdout
        else:
            master,slave=pty.openpty()
            run=subprocess.Popen([binary,*options],stdin=slave,stdout=slave,stderr=slave,env=e)
            os.close(slave)
            output=b''
            deadline=time.monotonic()+30
            while time.monotonic()<deadline:
                if select.select([master],[],[],0.2)[0]:
                    try: chunk=os.read(master,65536)
                    except OSError: break
                    if not chunk: break
                    output+=chunk
                    if answer and b'[y/N]' in output:
                        if mutate: p.write_bytes(bad+b'// concurrent edit\n')
                        os.write(master,answer+b'\n'); answer=None
            os.close(master)
            run.wait(timeout=2)
        assert contains.encode() in output and run.returncode==code and p.read_bytes()==content,(label,output)
        print(label,'OK')
    check('passing skips API','All tests pass',0,good)
    assert not pathlib.Path('../calls').exists()
    p.write_bytes(bad)
    check('dry run with exact location','Suggested edit: lib/billing/amount.js:3:3',1,bad,['--dry-run'])
    check('piped approval','interactive terminal',1,bad)
    check('decline','Edit declined',1,bad,answer=b'n')
    check('model path rejected','without paths',1,bad,scenario='path')
    check('stale review','Preserving current contents',1,bad+b'// concurrent edit\n',answer=b'y',mutate=True)
    p.write_bytes(bad)
    check('failed rerun rollback','Restored the original source',1,bad,answer=b'y',scenario='bad')
    check('approval and retest','All tests pass',0,good,answer=b'y')
    p.write_bytes(bad)
    test=pathlib.Path('checks/invoice.test.js')
    text=test.read_text()
    test.write_text(text+"\nafterAll(() => { if(amount()===99) require('fs').appendFileSync('lib/billing/amount.js','// concurrent edit\\n'); });\n")
    check('concurrent edit during rollback','Automatic restoration could not be completed',1,good.replace(b'return 17;',b'return 99;')+b'// concurrent edit\n',answer=b'y',scenario='bad')
    test.write_text(text)
    p.write_bytes(bad)

    config = pathlib.Path("ai-fix.config.json")
    settings = json.loads(config.read_text())
    outside = pathlib.Path("../outside.js")
    outside.write_text("// private fixture")
    pathlib.Path("link.js").symlink_to(outside)
    count = pathlib.Path("../calls").read_bytes()
    for target in ("../outside.js", "link.js", "custom-runner.cjs", "checks/invoice.test.js"):
        settings["mappings"]["checks/invoice.test.js"] = target
        config.write_text(json.dumps(settings))
        check("ineligible mapping " + target, "Invalid ai-fix.config.json", 1, bad)
    assert pathlib.Path("../calls").read_bytes() == count

if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="ai-fix-install-") as directory:
        fixture = build_fixture(pathlib.Path(directory))
        previous = pathlib.Path.cwd()
        try:
            os.chdir(fixture)
            verify()
        finally:
            os.chdir(previous)
