#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cp, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const packageDir = path.dirname(fileURLToPath(import.meta.url))
const templateDir = path.join(packageDir, 'template')
const packageJson = JSON.parse(
  await readFile(path.join(packageDir, 'package.json'), 'utf8'),
)

const help = `
  create-honest ${packageJson.version}

  Scaffold a new honest app (Hono + Drizzle + SQLite).

  Usage:
    npm create honest@latest [project-name] [options]
    pnpm create honest [project-name] [options]

  Options:
    --no-install       Skip dependency installation
    --pm <manager>     Package manager: pnpm, npm, yarn, bun
    -h, --help         Show this help
    -v, --version      Show the version

  Examples:
    npm create honest@latest my-app
    pnpm create honest my-app --pm pnpm
`

function fail(message) {
  console.error(`\n  ${message}\n`)
  process.exit(1)
}

function toPackageName(input) {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[._-]+/, '')
      .replace(/-+$/, '')
      .slice(0, 214) || 'honest-app'
  )
}

function commandAvailable(command) {
  return spawnSync(command, ['--version'], { stdio: 'ignore' }).status === 0
}

function detectPackageManager(requested) {
  if (requested) return requested

  const userAgent = process.env.npm_config_user_agent ?? ''
  if (userAgent.startsWith('pnpm/')) return 'pnpm'
  if (userAgent.startsWith('yarn/')) return 'yarn'
  if (userAgent.startsWith('bun/')) return 'bun'
  if (userAgent.startsWith('npm/')) return 'npm'

  return commandAvailable('pnpm') ? 'pnpm' : 'npm'
}

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })

    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${command} exited with code ${code}`))
    })
  })
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    allowNegative: true,
    options: {
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
      install: { type: 'boolean', default: true },
      pm: { type: 'string' },
    },
  })

  if (values.help) {
    console.log(help)
    return
  }

  if (values.version) {
    console.log(packageJson.version)
    return
  }

  if (positionals.length > 1) {
    fail(`Expected one project name, received: ${positionals.join(' ')}`)
  }

  if (values.pm && !['pnpm', 'npm', 'yarn', 'bun'].includes(values.pm)) {
    fail(`Unsupported package manager: ${values.pm}`)
  }

  if (!existsSync(path.join(templateDir, 'package.json'))) {
    fail(
      'The template files are missing. In a checkout, run `pnpm --filter create-honest prepare` first.',
    )
  }

  const requested = positionals[0] ?? 'honest-app'
  const targetDir = path.resolve(process.cwd(), requested)
  const appName = toPackageName(path.basename(targetDir))
  const packageManager = detectPackageManager(values.pm)

  if (existsSync(targetDir)) {
    const entries = await readdir(targetDir)
    if (entries.length > 0) {
      fail(`Target directory is not empty: ${targetDir}`)
    }
  }

  await cp(templateDir, targetDir, {
    recursive: true,
    force: false,
    errorOnExist: true,
  })

  // npm strips `.gitignore` from published tarballs; the template ships it as
  // `_gitignore` so the scaffolded project still gets one.
  await rename(
    path.join(targetDir, '_gitignore'),
    path.join(targetDir, '.gitignore'),
  )

  const targetPackagePath = path.join(targetDir, 'package.json')
  const targetPackage = JSON.parse(
    await readFile(targetPackagePath, 'utf8'),
  )
  targetPackage.name = appName
  await writeFile(
    targetPackagePath,
    `${JSON.stringify(targetPackage, null, 2)}\n`,
  )

  const relativeTarget = path.relative(process.cwd(), targetDir) || '.'

  let installed = false
  if (values.install) {
    console.log(`\n  Installing dependencies with ${packageManager}...\n`)
    try {
      await run(packageManager, ['install'], targetDir)
      installed = true
    } catch {
      console.warn(
        `\n  Dependency installation failed. Run \`${packageManager} install\` in ${relativeTarget} before starting.\n`,
      )
    }
  }

  console.log(`\n  Scaffolded ${appName} in ${relativeTarget}\n`)

  if (!installed) {
    console.log(`  cd ${relativeTarget}`)
    console.log(`  ${packageManager} install\n`)
  }

  console.log('  Next steps:')
  if (installed) console.log(`  cd ${relativeTarget}`)
  console.log('  mkdir -p db/data         # SQLite lives here')
  console.log('  cp .env.example .env     # set JWT_SECRET and PEPPER')
  console.log(`  ${packageManager} run db:migrate`)
  console.log(`  ${packageManager} run db:seed        # optional admin@example.com`)
  console.log(`  ${packageManager} run dev`)
  console.log('\n  Then open http://localhost:3000/doc-ui\n')
}

try {
  await main()
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
