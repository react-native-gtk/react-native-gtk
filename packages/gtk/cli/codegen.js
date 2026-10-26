/**
 * Generates a package's specs from its package.json's codegenConfig, as
 * React Native's Android build does, for the C++ the platform uses.
 * `react-native autolink-gtk` generates those of an app's packages; run as
 * `node codegen.js <package directory> <output directory>`, it generates one
 * package's, as the host's own build does for the Adwaita package.
 */

'use strict';

const childProcess = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

/**
 * Writes `content` to `file`, unless it already holds it, so an unchanged
 * file does not rebuild what depends on it.
 */
function writeIfChanged(file, content) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) {
    return;
  }
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, content);
}

// Copies the files of `source` into `target`, those that changed only.
function copyChanged(source, target) {
  for (const entry of fs.readdirSync(source, {withFileTypes: true})) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) {
      copyChanged(from, to);
    } else {
      writeIfChanged(to, fs.readFileSync(from, 'utf8'));
    }
  }
}

/**
 * Generates a package's specs, as React Native's Android build does, into
 * `outputDir`, rewriting only the files that changed. Returns the directory
 * with their C++.
 */
function generateSpecs(packageDir, codegenConfig, reactNativeDir, outputDir) {
  fs.mkdirSync(path.dirname(outputDir), {recursive: true});
  const generatedDir = fs.mkdtempSync(`${outputDir}.`);
  try {
    generateSpecsInto(packageDir, codegenConfig, reactNativeDir, generatedDir);
    copyChanged(generatedDir, outputDir);
  } finally {
    fs.rmSync(generatedDir, {recursive: true, force: true});
  }
  return path.join(outputDir, 'jni');
}

function generateSpecsInto(
  packageDir,
  codegenConfig,
  reactNativeDir,
  outputDir,
) {
  const {name, type = 'all', jsSrcsDir = '.', android = {}} = codegenConfig;
  const codegenDir = path.dirname(
    require.resolve('@react-native/codegen/package.json', {
      paths: [reactNativeDir],
    }),
  );
  const schema = path.join(outputDir, 'schema.json');
  childProcess.execFileSync(
    process.execPath,
    [
      path.join(codegenDir, 'lib/cli/combine/combine-js-to-schema-cli.js'),
      '--platform',
      'android',
      '--libraryName',
      name,
      schema,
      path.join(packageDir, jsSrcsDir),
    ],
    {stdio: 'inherit'},
  );
  childProcess.execFileSync(
    process.execPath,
    [
      path.join(reactNativeDir, 'scripts/generate-specs-cli.js'),
      '--platform',
      'android',
      '--schemaPath',
      schema,
      '--outputDir',
      outputDir,
      '--libraryName',
      name,
      '--libraryType',
      type,
      ...(android.javaPackageName != null
        ? ['--javaPackageName', android.javaPackageName]
        : []),
    ],
    {stdio: 'inherit'},
  );
}

if (require.main === module) {
  const [packageDir, outputDir] = process.argv.slice(2);
  if (packageDir == null || outputDir == null) {
    throw new Error(
      'Usage: node codegen.js <package directory> <output directory>',
    );
  }
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'),
  );
  const reactNativeDir = path.dirname(
    require.resolve('react-native/package.json', {paths: [packageDir]}),
  );
  generateSpecs(
    packageDir,
    packageJson.codegenConfig,
    reactNativeDir,
    path.resolve(outputDir),
  );
}

module.exports = {generateSpecs, writeIfChanged};
