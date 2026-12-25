'use strict';

const JSON5 = require('json5');

const specialValues = { null: null, true: true, false: false };

/**
 * Parses an inline loader query (`?name=[name].[ext]&emitFile=false`).
 *
 * This is loader-utils 2's `parseQuery`, which loader-utils 3 dropped in favour
 * of webpack 5's `this.getOptions()`. The two are not equivalent: `getOptions()`
 * leaves every value a string, so `emitFile=false` would arrive as the truthy
 * string "false", and it does not know the `+flag`, `-flag` and `key[]=` forms.
 */
function parseQuery(query) {
  if (!query.startsWith('?')) {
    throw new Error(
      "A valid query string passed to parseQuery should begin with '?'",
    );
  }

  const body = query.slice(1);

  if (!body) {
    return {};
  }

  if (body.startsWith('{') && body.endsWith('}')) {
    return JSON5.parse(body);
  }

  const result = Object.create(null);

  for (const arg of body.split(/[,&]/)) {
    const idx = arg.indexOf('=');

    if (idx >= 0) {
      const name = arg.slice(0, idx);
      let value = decodeURIComponent(arg.slice(idx + 1));

      if (Object.hasOwn(specialValues, value)) {
        value = specialValues[value];
      }

      if (name.endsWith('[]')) {
        const key = decodeURIComponent(name.slice(0, -2));

        if (!Array.isArray(result[key])) {
          result[key] = [];
        }

        result[key].push(value);
      } else {
        result[decodeURIComponent(name)] = value;
      }
    } else if (arg.startsWith('-')) {
      result[decodeURIComponent(arg.slice(1))] = false;
    } else if (arg.startsWith('+')) {
      result[decodeURIComponent(arg.slice(1))] = true;
    } else {
      result[decodeURIComponent(arg)] = true;
    }
  }

  return result;
}

/**
 * Reads the options from `loaderContext.query` rather than `getOptions()`, so a
 * loader that calls this one directly with its own `query` (url-loader's
 * fallback does) is still honoured.
 */
function getOptions(loaderContext) {
  const { query } = loaderContext;

  if (typeof query === 'string' && query !== '') {
    return parseQuery(query);
  }

  return query && typeof query === 'object' ? query : {};
}

module.exports = { getOptions, parseQuery };
