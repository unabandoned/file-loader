'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const { getOptions, parseQuery } = require('../src/getOptions');

const plain = (value) => ({ ...value });

test('parses inline queries the way loader-utils 2 did', () => {
  assert.deepEqual(plain(parseQuery('?')), {});
  assert.deepEqual(plain(parseQuery('?name=[name].[ext]&emitFile=false')), {
    name: '[name].[ext]',
    emitFile: false,
  });
  assert.deepEqual(plain(parseQuery('?+a,-b,c,d=null,e=true')), {
    a: true,
    b: false,
    c: true,
    d: null,
    e: true,
  });
  assert.deepEqual(plain(parseQuery('?a[]=1&a[]=2&b=%2F%3D')), {
    a: ['1', '2'],
    b: '/=',
  });
  assert.deepEqual(parseQuery("?{name:'x',limit:1}"), { name: 'x', limit: 1 });
  assert.throws(() => parseQuery('a=1'), /should begin with '\?'/);
});

test('a query cannot reach Object.prototype', () => {
  parseQuery('?__proto__[]=x&__proto__=y');
  assert.equal({}.x, undefined);
});

test('reads options from the query of the context', () => {
  const options = { name: 'x' };

  assert.equal(getOptions({ query: options }), options);
  assert.deepEqual(plain(getOptions({ query: '?a=1' })), { a: '1' });
  assert.deepEqual(getOptions({ query: '' }), {});
  assert.deepEqual(getOptions({}), {});
});
