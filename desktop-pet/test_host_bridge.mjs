// 用 DSH 自带的 Node 运行：ELECTRON_RUN_AS_NODE=1，DSH_INSTALL_DIR 指向 CLI 包。
// 只在隔离进程中挂载真实 WebServer + Connection；不启动 GUI，不读写 profile。
// PET_PYTHON 指定 Python。加 --built 测试 dist_new 中 exe 内嵌的 core 和协议标记。
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const requireHost = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'));
// DSH 安装时会将预发布版本也纳入匹配。避免只查字符串前缀，漏掉放宽范围的 || 分支。
const semver = requireHost('semver');
const { engines, version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const runtime = requireHost('./package.json').version;
const options = { includePrerelease: true };
assert.ok(engines?.dsh && semver.validRange(engines.dsh, options), 'missing or invalid engines.dsh');
assert.ok(semver.subset(engines.dsh, '>=0.2.3', options), 'DSH range includes hosts without route admission');
assert.ok(semver.satisfies(runtime, engines.dsh, options), `unsupported test host ${runtime}`);
console.log('PASS engines.dsh', engines.dsh, 'host', runtime);
const { Context } = requireHost('@deepseek-ai/cordis');
const { WebServer } = requireHost('@deepseek-ai/dsh-host-webserver');
const connection = requireHost('@deepseek-ai/dsh-client-connection');
const pluginUrl = new URL('../index.js', import.meta.url).href;
const built = process.argv.includes('--built');
const dist = join(import.meta.dirname, 'dist_new', 'DSH珍珠贝悬浮球');
const protocol = built ? readFileSync(join(dist, '_internal', 'pet-protocol.txt'), 'utf8').trim() : '1';
let launch;
globalThis.mockSpawn = (file, args, opts) => {
  assert.ok(file.endsWith('DSH珍珠贝悬浮球.exe'), 'must not download or launch any executable');
  assert.deepEqual(args, []);
  launch = opts.env;
  return Object.assign(new EventEmitter(), { kill() {} });
};
// 模拟已安装桌面包，并截获传给子进程的真实启动参数。只替换本插件的两个导入。
const hooks = registerHooks({
  resolve(spec, context, next) {
    if (context.parentURL === pluginUrl) {
      if (spec.startsWith('@deepseek-ai/')) {
        return { shortCircuit: true, url: pathToFileURL(requireHost.resolve(spec)).href };
      }
      const stub = {
        'node:child_process': 'export const spawn = globalThis.mockSpawn;',
        'node:fs': `import fs from 'node:fs';
          export const statSync = () => ({isFile: () => true});
          export const readFileSync = (file, ...args) => file.endsWith('pet-protocol.txt') ? ${JSON.stringify(protocol)} : fs.readFileSync(file, ...args);`
      }[spec];
      if (stub) return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stub) };
    }
    return next(spec, context);
  }
});
const plugin = await import(pluginUrl);
hooks.deregister();
delete globalThis.mockSpawn;

const ctx = new Context();
const server = ctx.plugin(WebServer, { host: '127.0.0.1', port: 0 });
const auth = ctx.plugin(connection, {});
try {
  const web = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Cordis services unavailable')), 5000);
    ctx.inject(['webServer', 'connection'], c => { clearTimeout(timer); resolve(c.webServer); });
  });
  const companion = ctx.plugin({ name: 'bridge-test', inject: ['webServer'], apply: c => plugin.apply(c) });
  await new Promise(resolve => setImmediate(resolve));
  const state = web.getOrigin() + plugin.STATE_ENDPOINT;
  const config = web.getOrigin() + plugin.CONFIG_ENDPOINT;
  const status = async (url, method = 'GET', headers = {}, body) => {
    const response = await fetch(url, { method, headers, body });
    await response.arrayBuffer();
    return response.status;
  };
  assert.equal(await status(state), 401);
  assert.equal(await status(config), 401);
  assert.equal(await status(config, 'PATCH'), 401);
  assert.equal(await status(state, 'GET', { authorization: 'Bearer invalid' }), 401);
  assert.equal(await status(state, 'GET', { authorization: 'Bearer ' + '0'.repeat(64) }), 401);
  assert.equal(launch?.DSH_PET_PORT, String(web.port), 'managed pet must use the host port');
  assert.ok(/^[a-f0-9]{64}$/.test(launch.DSH_PET_KEY));
  const headers = { authorization: 'Bearer ' + launch.DSH_PET_KEY };
  assert.equal(await status(config, 'GET', headers), 401);
  assert.equal(await status(state, 'POST', headers), 401);
  assert.equal(await status(web.getOrigin() + '/api', 'GET', headers), 401);
  // 仅在此隔离服务注册测试 Peer，验证正常 Web 登录路径也仍然可用。
  const unregister = ctx.get('connection.authentication').register({
    authenticate: req => req.headers['x-test-page'] === 'yes' ? ctx.get('connection').browserPeer : undefined
  });
  const page = { 'x-test-page': 'yes' };
  const snapshot = await fetch(state, { headers: page });
  assert.equal(snapshot.status, 200);
  assert.equal((await snapshot.json()).version, version);
  console.log('PASS authenticated snapshot version', version);
  const readSize = async () => {
    const response = await fetch(config, { headers: page });
    assert.equal(response.status, 200);
    return (await response.json()).petSize;
  };
  const before = await readSize();
  assert.ok(Number.isFinite(before));
  // 即使携带有效身份，跨站网页也不能读取会话或修改设置。发合法的配置体以排除解析失败。
  const body = JSON.stringify({ petSize: before === 76 ? 77 : 76 });
  for (const identity of [page, headers]) {
    for (const source of [{ origin: 'https://invalid.example' }, { 'sec-fetch-site': 'cross-site' }]) {
      const crossSite = { ...identity, ...source, 'content-type': 'application/json' };
      assert.equal(await status(state, 'GET', crossSite), 403);
      assert.equal(await status(config, 'PATCH', crossSite, body), 403);
      assert.equal(await readSize(), before);
    }
  }
  console.log('PASS cross-site state reads and config writes denied; settings unchanged');
  await unregister();
  const check = async expected => {
    const { stdout } = await promisify(execFile)(process.env.PET_PYTHON || 'python', ['-B', '-c', `
import os, sys, types
if sys.argv[2]:
    from PyInstaller.archive.readers import CArchiveReader
    exe = CArchiveReader(sys.argv[2])
    pyz = exe.open_embedded_archive(next(k for k in exe.toc if k.endswith('.pyz')))
    core = sys.modules['core'] = types.ModuleType('core')
    exec(pyz.extract('core'), vars(core))
else:
    import core
c = core.StateClient(1)
assert c.port == int(os.environ['DSH_PET_PORT'])
c.set_port(1)
assert c._probe(1) is None
c._listening_ports = lambda: (_ for _ in ()).throw(AssertionError('managed client scanned ports'))
c._key = '0' * 64
assert not c._find_port() and not c.push_config({'petSize': 99}) and c.state == 'DISCONNECTED'
c._key = os.environ['DSH_PET_KEY']
assert c._find_port() and c.online and c.state == sys.argv[1], c.state
assert os.environ['DSH_PET_KEY'] not in str(c.latest)
if c.state == 'IDLE':
    assert c.push_config({'petSize': 65}) and not c.push_config({'badKey': 1})
    assert c._probe(c.port)['config']['petSize'] == 65
print(c.state)
`, expected, built ? join(dist, 'DSH珍珠贝悬浮球.exe') : ''], { cwd: import.meta.dirname, env: launch, timeout: 8000 });
    assert.equal(stdout.trim(), expected);
    console.log('PASS', expected);
  };
  await check('IDLE');
  let seq = 0;
  const event = (type, data) => ctx.emit('session/event', { id: 'test' }, { type, data, seq: ++seq, time: Date.now() });
  event('turn/start', { turn: 1 });
  await check('THINKING');
  event('tool/call', { turn: 1, step: 1, name: 'read', callId: 'tool-1', arguments: '{}' });
  await check('WORKING');
  event('tool/result', { turn: 1, step: 1, message: { toolCallId: 'tool-1', source: { kind: 'tool', callId: 'tool-1' } } });
  await check('THINKING');
  event('turn/end', { turn: 1, reason: { kind: 'completed' } });
  await check('SUCCESS');
  await companion.dispose();
  assert.equal(await status(state, 'GET', headers), 404);
  console.log('PASS admission, config, lifecycle');
} finally {
  await auth.dispose();
  await server.dispose();
}
