// Builds `template/` from the app at the repo root.
//
// The scaffolder is a copy of this repository, but the app stays the single
// source of truth: nothing is duplicated in Git. `prepare` regenerates the
// template from the checkout on install and before packing.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(packageDir, '../..')
const templateDir = path.join(packageDir, 'template')

// App files only: no scaffolder sources, no lockfile (the user installs their
// own), and no workspace package list.
const entries = [
  'src',
  'drizzle',
  'drizzle.config.ts',
  'tsconfig.json',
  'tsdown.config.ts',
  'vitest.config.ts',
  '.env.example',
  '.env.test.example',
  'README.md',
  'LICENSE',
]

await rm(templateDir, { recursive: true, force: true })
await mkdir(templateDir, { recursive: true })

for (const entry of entries) {
  await cp(path.join(repoRoot, entry), path.join(templateDir, entry), {
    recursive: true,
  })
}

// The app is not a monorepo, but pnpm 12 keeps build allowances and release-age
// exceptions in pnpm-workspace.yaml. Keep those settings, drop the `packages`
// list that only exists for this repository's scaffolder.
const workspace = (
  await readFile(path.join(repoRoot, 'pnpm-workspace.yaml'), 'utf8')
).replace(/^packages:\n(?:[ \t]+.*\n)+\n?/m, '')
await writeFile(path.join(templateDir, 'pnpm-workspace.yaml'), workspace)

// npm strips `.gitignore` files from published tarballs, so ship it under a
// temporary name and let the CLI rename it after scaffolding.
const gitignore = (await readFile(path.join(repoRoot, '.gitignore'), 'utf8'))
  .split('\n')
  .filter(
    (line) =>
      !line.includes('scaffolder artifacts') &&
      !line.includes('packages/create-honest/template/') &&
      line.trim() !== '*.tgz',
  )
  .join('\n')
await writeFile(path.join(templateDir, '_gitignore'), gitignore)

// Sections that only make sense in this repository (how to scaffold it, how to
// publish the scaffolder) stay out of the generated project's README.
const readme = (
  await readFile(path.join(templateDir, 'README.md'), 'utf8')
).replace(
  /<!-- scaffolder:remove-start -->[\s\S]*?<!-- scaffolder:remove-end -->\n*/g,
  '',
)
await writeFile(path.join(templateDir, 'README.md'), readme)

const appPackage = JSON.parse(
  await readFile(path.join(repoRoot, 'package.json'), 'utf8'),
)

const templatePackage = {
  ...appPackage,
  name: 'honest',
  version: '0.0.1',
  license: 'MIT',
}

// The app must not be published itself; the scaffolded project can be.
delete templatePackage.private
delete templatePackage.repository
delete templatePackage.description

await writeFile(
  path.join(templateDir, 'package.json'),
  `${JSON.stringify(templatePackage, null, 2)}\n`,
)

console.log(`Prepared scaffolder template in ${path.relative(repoRoot, templateDir)}`)
