import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const engine = process.env.RENOVATE_DIST ?? '/usr/local/renovate/dist';
const load = path => import(`${engine}/${path}.js`);
const require = createRequire(`${engine}/renovate.js`);
const { parse } = require('yaml');
const { inc } = require('semver');
const { getConfig } = await load('config/defaults');
const { getManagerConfig } = await load('config/index');
const { mergeChildConfig } = await load('config/utils');
const { resolveConfigPresets } = await load('config/presets/index');
const { getEnabledManagersList } = await load('modules/manager/index');
const { getMatchingFiles } = await load('workers/repository/extract/file-match');
const { getManagerPackageFiles } = await load('workers/repository/extract/manager-files');
const { flattenUpdates } = await load('workers/repository/updates/flatten');
const { applyPackageRules } = await load('util/package-rules/index');
const { filterInternalChecks } = await load('workers/repository/process/lookup/filter-checks');
const { get: getVersioning } = await load('modules/versioning/index');
const { GlobalConfig } = await load('config/global');
GlobalConfig.set({ localDir: process.cwd() });

const read = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const local = JSON.parse(await read('renovate.json'));
const { config: shared } = await resolveConfigPresets(JSON.parse(await read('default.json')));
// Exercise the current shared policy plus local exceptions without fetching a
// versioned GitHub preset. Published presets remain separately review-gated.
const { extends: ignored, ...localPolicy } = local;
const effective = mergeChildConfig(mergeChildConfig(getConfig(), shared), localPolicy);
const packageName = 'ghcr.io/renovatebot/renovate';
const files = ['.github/workflows/renovate.yml', '.github/workflows/ci.yml', 'README.md'];
const packages = {};
for (const manager of getEnabledManagersList(effective.enabledManagers)) {
  const base = { ...getManagerConfig(effective, manager), manager };
  const configs = manager === 'regex'
    ? effective.customManagers.filter(custom => custom.customType === manager)
      .map(custom => mergeChildConfig(base, custom))
    : [base];
  for (const config of configs) {
    const fileList = getMatchingFiles(config, files);
    const extracted = await getManagerPackageFiles({ ...config, fileList });
    const images = extracted.map(file => ({
      ...file, deps: file.deps.filter(dep => (dep.packageName ?? dep.depName) === packageName),
    })).filter(file => file.deps.length);
    if (images.length) packages[manager] = [...(packages[manager] ?? []), ...images];
  }
}
const imageFiles = Object.values(packages).flat();
const runner = parse(await read(files[0])).jobs.renovate.container.image;
const ci = parse(await read(files[1])).jobs.policy.steps
  .find(step => step.env?.RENOVATE_IMAGE).env.RENOVATE_IMAGE;
assert.equal(ci, runner, 'CI must execute the same engine as the runner');
for (const filename of files) {
  const deps = imageFiles.filter(file => file.packageFile === filename).flatMap(file => file.deps);
  assert.equal(deps.length, 1, `${filename}: exactly one tracked Renovate image`);
  assert.equal(`${packageName}:${deps[0].currentValue}@${deps[0].currentDigest}`, runner, filename);
}
const currentVersion = imageFiles[0].deps[0].currentValue;
for (const [updateType, newValue] of [
  ['minor', inc(currentVersion, 'minor')],
  ['major', inc(currentVersion, 'major')],
  ['digest', currentVersion],
]) {
  const pending = structuredClone(packages);
  for (const file of Object.values(pending).flat()) {
    for (const dep of file.deps) dep.updates = [{
      updateType, newValue, newVersion: newValue,
      newMajor: Number(newValue.split('.')[0]), newMinor: Number(newValue.split('.')[1]),
      newDigest: `sha256:${'1'.repeat(64)}`,
    }];
  }
  const updates = await flattenUpdates(effective, pending);
  assert.equal(updates.length, 3, `${updateType}: all image references must update`);
  assert.equal(new Set(updates.map(update => update.branchName)).size, 1,
    `${updateType}: all image references must share one branch`);
  for (const update of updates) {
    assert.equal(update.pinDigests, true);
    assert.equal(update.automerge, true);
    assert.equal(update.minimumReleaseAge, null);
    const result = await filterInternalChecks({ ...update, currentVersion },
      getVersioning('docker'), updateType, [{ version: newValue }]);
    assert.equal(result.pendingChecks, false, 'undated engine updates must be eligible');
  }
}
for (const dep of [
  { datasource: 'docker', packageName: 'ghcr.io/example/other', manager: 'github-actions' },
  { datasource: 'github-tags', packageName: 'actions/checkout', manager: 'github-actions' },
]) {
  const rule = await applyPackageRules({ ...effective, ...dep, depName: dep.packageName });
  assert.equal(rule.minimumReleaseAge, '3 days', 'other dependencies retain release aging');
  const result = await filterInternalChecks({ ...rule, currentVersion: '1.0.0' },
    getVersioning('semver'), 'minor', [{ version: '1.1.0' }]);
  assert.equal(result.pendingChecks, true, 'other undated dependencies stay pending');
}
const pin = await applyPackageRules({ ...effective, datasource: 'docker', packageName,
  depName: packageName, manager: 'github-actions', updateType: 'pinDigest' });
assert.equal(pin.automerge, false, 'initial digest pins still require review');
console.log('Self-updates passed: real discovery, coordinated minor/major/digest branches, and narrow age exception.');
