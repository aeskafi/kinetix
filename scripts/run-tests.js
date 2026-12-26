#!/usr/bin/env node
/**
 * Kinetix — Lightweight Zero-Dependency TypeScript Unit Test Runner
 * Compiles tests/*.test.ts + imported electron/services/*.ts into a temp directory
 * using the project's TypeScript compiler and executes them with Node's native test runner.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');

const rootDir = path.resolve(__dirname, '..');
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kinetix-tests-'));

function collectFiles(dir, predicate) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, predicate));
    } else if (predicate(full)) {
      results.push(full);
    }
  }
  return results;
}

try {
  const testFiles = collectFiles(path.join(rootDir, 'tests'), (f) => f.endsWith('.test.ts'));
  const serviceFiles = [
    path.join(rootDir, 'electron', 'services', 'repository', 'repositoryService.ts'),
    path.join(rootDir, 'electron', 'services', 'security', 'securityService.ts'),
    path.join(rootDir, 'electron', 'services', 'security', 'biometrics.ts'),
    path.join(rootDir, 'electron', 'services', 'anime', 'animeService.ts'),
  ];

  const program = ts.createProgram([...testFiles, ...serviceFiles], {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.Node10,
    esModuleInterop: true,
    skipLibCheck: true,
    rootDir,
    outDir,
    strict: false,
  });

  const emitResult = program.emit();
  const diagnostics = ts
    .getPreEmitDiagnostics(program)
    .concat(emitResult.diagnostics)
    .filter((d) => d.category === ts.DiagnosticCategory.Error);

  if (diagnostics.length > 0) {
    for (const d of diagnostics) {
      console.error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    }
    process.exit(1);
  }

  // Symlink root repository fixtures so tests can resolve ../kinetix-default-repo.json cleanly
  for (const fixture of ['kinetix-default-repo.json', 'kinetix-default-trackers.txt']) {
    const src = path.join(rootDir, fixture);
    const dst = path.join(outDir, fixture);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst);
    }
  }

  const compiledTests = testFiles.map((f) =>
    path.join(outDir, path.relative(rootDir, f).replace(/\.ts$/, '.js'))
  );

  execFileSync(process.execPath, ['--test', ...compiledTests], {
    stdio: 'inherit',
  });
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
