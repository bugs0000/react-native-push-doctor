/** Minimal Jest transformer: TypeScript -> CommonJS via typescript.transpileModule (no ts-jest/babel needed). */
'use strict';
const ts = require('typescript');
const crypto = require('crypto');

module.exports = {
  process(src, filename) {
    const out = ts.transpileModule(src, {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, esModuleInterop: true, resolveJsonModule: true, sourceMap: false, inlineSourceMap: true },
    });
    return { code: out.outputText };
  },
  getCacheKey(src, filename) {
    return crypto.createHash('sha1').update(src).update(filename).update(ts.version).digest('hex');
  },
};
