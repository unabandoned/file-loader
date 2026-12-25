'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const webpack = require('webpack');

const fixtures = path.join(__dirname, 'fixtures');

/**
 * Builds `source` with webpack into a temporary directory.
 *
 * Returns what the bundle exports, the names and info of the emitted assets
 * (the bundle itself aside) and any errors.
 */
module.exports = async function compile(
  source,
  { rules = [], publicPath = '' } = {},
) {
  const outputPath = fs.mkdtempSync(path.join(os.tmpdir(), 'loader-test-'));
  const compiler = webpack({
    mode: 'development',
    devtool: false,
    target: 'node',
    context: fixtures,
    entry: `data:text/javascript,${encodeURIComponent(source)}`,
    output: {
      path: outputPath,
      publicPath,
      filename: 'bundle.js',
      library: { type: 'commonjs2' },
    },
    resolveLoader: {
      alias: {
        'loader-under-test': path.resolve(__dirname, '../src/index.js'),
      },
    },
    module: {
      // Lets the inline entry use require() as well as import.
      rules: [
        { mimetype: 'text/javascript', type: 'javascript/auto' },
        ...rules,
      ],
    },
  });

  try {
    const stats = await new Promise((resolve, reject) => {
      compiler.run((err, result) => (err ? reject(err) : resolve(result)));
    });
    const { errors } = stats.toJson({ all: false, errors: true });
    const assets = Object.fromEntries(
      [...stats.compilation.assetsInfo].filter(
        ([name]) => name !== 'bundle.js',
      ),
    );
    const contents = Object.fromEntries(
      Object.keys(assets).map((name) => [
        name,
        fs.readFileSync(path.join(outputPath, name.split('?')[0])),
      ]),
    );

    let exported;
    if (errors.length === 0) {
      const module = { exports: {} };
      const bundle = fs.readFileSync(
        path.join(outputPath, 'bundle.js'),
        'utf8',
      );
      vm.runInNewContext(bundle, { module, exports: module.exports, require });
      exported = module.exports;
    }

    return { exported, assets, contents, errors: errors.map((e) => e.message) };
  } finally {
    await new Promise((resolve) => compiler.close(resolve));
    fs.rmSync(outputPath, { recursive: true, force: true });
  }
};
