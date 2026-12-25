'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const loader = require('..');
const compile = require('./compile');

const png = fs.readFileSync(path.join(__dirname, 'fixtures/file.png'));

const build = (options, extra = {}) =>
  compile(extra.source ?? "export { default } from './file.png';", {
    rules: [
      { test: /\.png$/, use: [{ loader: 'loader-under-test', options }] },
    ],
    ...extra,
  });

test('exports the loader itself, in raw mode', () => {
  assert.equal(typeof loader, 'function');
  assert.equal(loader.raw, true);
});

test('emits the file unchanged under its content hash', async () => {
  const { exported, assets, contents, errors } = await build();
  const [name, ...rest] = Object.keys(assets);

  assert.deepEqual(errors, []);
  assert.deepEqual(rest, []);
  assert.match(name, /^[0-9a-f]{16}\.png$/);
  assert.equal(exported.default, name);
  assert.ok(contents[name].equals(png));
  assert.equal(assets[name].immutable, true);
  assert.equal(assets[name].sourceFilename, 'file.png');
});

test('name: template, function, and an explicit hash type', async () => {
  const template = await build(
    { name: '[path][name].[ext]' },
    {
      source: "export { default } from './nested/file.png';",
      publicPath: 'https://cdn.example.com/',
    },
  );
  assert.equal(
    template.exported.default,
    'https://cdn.example.com/nested/file.png',
  );
  assert.equal(template.assets['nested/file.png'].immutable, undefined);
  assert.equal(
    template.assets['nested/file.png'].sourceFilename,
    'nested/file.png',
  );

  const query = await build(
    { name: '[name].[ext][query]' },
    {
      source: "export { default } from './file.png?foo=bar';",
    },
  );
  assert.equal(query.exported.default, 'file.png?foo=bar');

  const fn = await build(
    {
      name: (resourcePath, resourceQuery) =>
        `${path.basename(resourcePath, '.png')}-${resourceQuery.slice(1)}.[ext]`,
    },
    { source: "export { default } from './file.png?foo';" },
  );
  assert.equal(fn.exported.default, 'file-foo.png');

  // The name file-loader 6 gave this file by asking for the same hash.
  const md5 = await build({ name: '[md5:contenthash:hex:8].[ext]' });
  assert.equal(
    md5.exported.default,
    `${require('node:crypto').createHash('md5').update(png).digest('hex').slice(0, 8)}.png`,
  );
  assert.equal(md5.assets[md5.exported.default].immutable, true);
});

test('regExp captures can be used in the name', async () => {
  const { exported } = await build(
    { regExp: /(nested)\/file\.png$/, name: '[1]-[name].[ext]' },
    { source: "export { default } from './nested/file.png';" },
  );
  assert.equal(exported.default, 'nested-file.png');
});

test('context changes what [path] is relative to', async () => {
  const { exported } = await build({
    name: '[path][name].[ext]',
    context: path.resolve(__dirname, '..'),
  });
  assert.equal(exported.default, 'test/fixtures/file.png');
});

test('outputPath and publicPath: string and function', async () => {
  const strings = await build({
    name: '[name].[ext]',
    outputPath: 'out',
    publicPath: 'https://cdn.example.com/public',
  });
  assert.deepEqual(Object.keys(strings.assets), ['out/file.png']);
  assert.equal(
    strings.exported.default,
    'https://cdn.example.com/public/file.png',
  );

  const functions = await build({
    name: '[name].[ext]',
    outputPath: (url, resourcePath) => `${path.basename(resourcePath)}/${url}`,
    publicPath: (url) => `/p/${url}`,
  });
  assert.deepEqual(Object.keys(functions.assets), ['file.png/file.png']);
  assert.equal(functions.exported.default, '/p/file.png');
});

test('postTransformPublicPath rewrites the emitted expression', async () => {
  const { exported } = await build({
    name: '[name].[ext]',
    postTransformPublicPath: (p) => `'cdn/' + ${p}`,
  });
  assert.equal(exported.default, 'cdn/file.png');
});

test('esModule: false exports with module.exports', async () => {
  const { exported } = await build(
    { name: '[name].[ext]', esModule: false },
    { source: "module.exports = require('./file.png');" },
  );
  assert.equal(exported, 'file.png');
});

test('emitFile: false resolves the URL without emitting', async () => {
  const { exported, assets } = await build({
    name: '[name].[ext]',
    emitFile: false,
  });
  assert.equal(exported.default, 'file.png');
  assert.deepEqual(assets, {});
});

test('inline queries keep their booleans', async () => {
  const { exported, assets, errors } = await compile(
    "export { default } from '!loader-under-test?name=img/[name]-[contenthash].[ext]&emitFile=false!./file.png';",
  );
  assert.deepEqual(errors, []);
  assert.match(exported.default, /^img\/file-[0-9a-f]{16}\.png$/);
  assert.deepEqual(assets, {});
});

test('rejects invalid options', async () => {
  for (const options of [
    { name: true },
    { emitFile: 'false' },
    { regExp: 1 },
  ]) {
    const { errors } = await build(options);
    assert.match(errors.join('\n'), /Invalid options object\. File Loader/);
  }
});
