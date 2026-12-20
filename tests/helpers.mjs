import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);

// Compile the existing TypeScript without adding a test runner dependency.
// A load simulates a fresh server. Pass the same runtime to share warm state
// across separately compiled API routes.
export function loadTs(
  relativePath,
  overrides = {},
  runtime = Object.create(globalThis)
) {
  const filename = path.resolve(root, relativePath);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX
    }
  }).outputText;
  const exports = {};

  const localRequire = specifier => {
    if (Object.hasOwn(overrides, specifier)) return overrides[specifier];

    if (specifier.startsWith('.') || specifier.startsWith('@/')) {
      const target = specifier.startsWith('@/')
        ? path.join(root, 'src', specifier.slice(2))
        : path.resolve(path.dirname(filename), specifier);

      return loadTs(
        fs.existsSync(`${target}.ts`) ? `${target}.ts` : `${target}.tsx`,
        overrides,
        runtime
      );
    }

    return require(specifier);
  };

  new Function('exports', 'require', 'globalThis', output)(
    exports,
    localRequire,
    runtime
  );

  return exports;
}

export function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;

      return this;
    },
    json(body) {
      this.body = body;

      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    }
  };
}
