# Renovate repository responsibilities

## Three-day release age

The v1.2.0 preset reduces the ordinary minimum release age from seven days to
three. Recognized security updates still bypass aging and require CI. Missing
publication timestamps still hold ordinary updates pending. The central runner
has a repository-local exception for its own image so missing GHCR timestamps
do not prevent coordinated runner/CI engine updates. Consumers keep their
pinned preset until they adopt the new release; release tags are not moved.

## Major and security update rollout

The v1.1.0 preset allows major and security dependency updates to automerge.
Adopt it only after the target has active, nonempty required CI checks with no
Renovate bypass. Security updates bypass the configured release delay, not CI.
Initial pins and shared-preset changes remain review-only. Existing compatibility
constraints and deployment boundaries still apply; merging is not deployment
approval, an infrastructure apply, or a runtime acceptance test.

The central workflow matrix defines the repositories enrolled in the runner.
Consumer PRs and CI protection changes are staged separately. The historical
audit below describes the pre-rollout state, not proof of current enforcement.


Audited 2026-11-14 against repository configs and GitHub main-branch rules.

The runner lives only in `martinemde/renovate-config`. The workflow matrix is the
source of truth for enrollment; this document explains responsibility, not a
second runner configuration. Per-repository rules override the shared preset.

| Repository | Responsibility / current policy | Main required checks observed |
| --- | --- | --- |
| renovate-config | Shared versioned policy, central App runner, its own action/image updates | policy |
| dotfiles | Personal tool, plugin, runtime and dotfile dependency pins | Nine integrity/unit/integration checks |
| martinemde.com | Blog dependencies/tooling; local recommended preset, manual merge | None (deletion/force-push protection only) |
| micropub-publisher | App dependencies/tooling; local recommended preset, manual merge | conformance; Unit tests; Lint and type checks |
| almanac | Targeted but **skipped**: no Renovate config on main; no GitHub CI | None |
| containers | Build-input pins, source-version proposals and GitHub Actions; merge rebuilds/publishes | None |
| beelink | Allowlisted deployed/candidate Quadlet image references, not host-wide package management | None |
| homeassistant | Routine tested dependency updates automerge; NATS/Gemini, tools, add-on bases, major/pins/security/preset review-only; no deployment/flashing | dependency-tests |
| dohm-ble | Routine updates automerge; major/pins/security/preset review-only; no BLE operations | Home Assistant hassfest, HACS, Unit tests |
| unifi | Routine updates automerge after schema validation; operator plan/apply remains separate | validate |

## Dependabot migration

The central runner also enrolls the active repositories from the December 15
Dependabot sweep. New consumers extend the reviewed v1.1.0 preset with both a
final all-package `automerge: false` rule and
`vulnerabilityAlerts: { "automerge": false }`. Both are needed: OSV-generated
security rules force values from `vulnerabilityAlerts` after package rules.
Enrollment does not establish CI coverage or authorize automatic merging.
Existing consumer policies remain unchanged.
Archived `skillet` and `raix-bedrock` are excluded and remain archived.
`sublet-js` is intentionally excluded from the runner.

Remove Dependabot version-update configuration and disable automated security-fix
PRs after verifying Renovate activation. Keep dependency graphs and vulnerability
alerts enabled so Renovate can use advisories. Almanac assists Renovate-authored
PRs; it is not the updater or a replacement for checks.

## Publication is not deployment

Containers owns base-image recipe updates and publication. Beelink owns consumer
pin proposals. Those are separate PRs: rebuilding an image does not advance an
immutable consumer digest. Rethink's CI-verified-main publication/controller flow
is separate; do not add a redundant source-pin/deployment bot. Legacy local-only
image IDs cannot be discovered as registry packages. Do not broaden the Quadlet
allowlist without reviewing the affected service's update/maintenance contract.

Containers is review-only. The local audit patch makes beelink fully review-only
(actions otherwise inherited automerge); publish that patch before treating all
beelink proposals as manual merge. NUI version proposals need coordinated
source commit, checksum and possibly lock-overlay review; a version-only PR is
not expected to build. No workflow here authorizes runtime migration or restart.

## Local consumer improvements prepared

Validated with the central pinned Renovate engine, not yet pushed:

- Beelink: enable shared-preset updates, disable automerge for every manager,
  and exclude the controller-owned Rethink digest from Renovate discovery.
- Containers: explain the NUI revision/checksum/overlay review checklist in its
  version-update PR body. Existing integrity checks remain unchanged.

GHCR Docker releases lack timestamps in the inspected Renovate datasource;
strict timestamp-required aging can suppress proposals forever, including NUI
consumer digest updates. This audit does **not** weaken that policy. Decide
whether to allow a narrow manually reviewed no-timestamp exception or supply an
independent publication-age check. Waiting longer does not create a missing timestamp.

## Consumer gaps

- Blog and micropub duplicate the baseline rather than use the shared owner
  preset. Both explicitly disable automerge. Consolidation must preserve that
  override and the blog's `typescript <7` compatibility rule. Do not change their
  merge policy merely by adopting the shared preset.
- Blog's required-CI ruleset is disabled and names stale contexts. Its actual
  jobs are `check` and `test`; CI has no build. Add a build and fix contexts
  before enabling enforcement. Micropub already requires its actual checks and
  builds in conformance; let Renovate propose outstanding action digest pins.
- Almanac needs a repo config and Rust CI before it is an effective consumer.
  The runner uses `requireConfig=required` with onboarding disabled, so its
  current green dry-run job is a skip, not evidence of update coverage. Keep
  automerge off when onboarding. Its application can assist Renovate PRs but
  does not replace dependency discovery.
- Containers/beelink have no enforced main checks, but remain manual merge.
  Add required existing container smoke checks before considering automerge;
  beelink needs meaningful static validation plus separate runtime acceptance.

## Improvements and outstanding checks

- Retired dotfiles scheduling/live writes; centralized one writer and App secrets.
- Added containers, beelink and the runner itself to the central explicit targets.
- Dry runs use single-target **read-only** App tokens so private beelink can be
  inspected; public-only fallback without an App ID uses GITHUB_TOKEN.
- Central policy/runner tests pass locally; initial central GitHub policy CI passed.
- GitHub branch protection does not itself prove test quality. Review-only repos
  with no required checks can still be manually merged without successful CI.
- Audit automerge eligibility alongside effective required checks before enabling
  additional automatic merges. Required checks and preset policy are independent.
- App credentials being present is not live activation evidence. Verify a central
  live job and an App-authored dashboard/PR. Never run the hosted Mend writer or
  the old dotfiles live workflow alongside the central writer.
