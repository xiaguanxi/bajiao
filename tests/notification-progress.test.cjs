const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');

for (const name of ['PlaybackMediaProgress', 'AppSession']) {
  test('native ' + name + ' behavior', () => {
    const ext = process.platform === 'win32' ? '.exe' : '';
    const toolsJdk = fs.existsSync('.tools') && fs.readdirSync('.tools').find(n => n.startsWith('jdk-'));
    const jdk = process.env.JAVA_HOME || (toolsJdk ? path.resolve('.tools', toolsJdk) : '');
    const bin = exe => jdk ? path.join(jdk, 'bin', exe + ext) : exe + ext;
    const out = path.resolve('artifacts/notification-progress/java');
    fs.mkdirSync(out, { recursive: true });
    execFileSync(bin('javac'), ['-encoding', 'UTF-8', '-d', out,
      'app/src/main/java/com/vocast/app/' + name + '.java', 'tests/' + name + 'Test.java']);
    assert.match(execFileSync(bin('java'), ['-cp', out, 'com.vocast.app.' + name + 'Test'], { encoding: 'utf8' }), /PASS/);
  });
}
