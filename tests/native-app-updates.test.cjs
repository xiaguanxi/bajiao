'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
test('native release selection, version ordering and download links', () => {
  const ext = process.platform === 'win32' ? '.exe' : '';
  const toolsJdk = fs.existsSync('.tools') && fs.readdirSync('.tools').find(name => name.startsWith('jdk-'));
  const jdk = process.env.JAVA_HOME || (toolsJdk ? path.resolve('.tools', toolsJdk) : '');
  const bin = exe => jdk ? path.join(jdk, 'bin', exe + ext) : exe + ext;
  const json = process.env.JSON_JAR || path.resolve('.tools/json.jar');
  const out = path.resolve('artifacts/app-updates/java');
  fs.mkdirSync(out, { recursive: true });
  execFileSync(bin('javac'), ['-encoding', 'UTF-8', '-cp', json, '-d', out, 'app/src/main/java/com/vocast/app/AppUpdates.java', 'tests/AppUpdatesTest.java']);
  const result = execFileSync(bin('java'), ['-Dfile.encoding=UTF-8', '-cp', [out, json].join(path.delimiter), 'com.vocast.app.AppUpdatesTest'], { encoding: 'utf8' });
  assert.match(result, /PASS native app updates/);
  console.log(result.trim());
});
