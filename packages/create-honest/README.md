# create-honest

Scaffold a new [honest](https://github.com/amusement-lab/honest) app: Hono +
Drizzle + SQLite with a NestJS-style structure.

```bash
npm create honest@latest my-app
# or
pnpm create honest my-app
```

```text
npm create honest@latest [project-name] [options]

  --no-install       Skip dependency installation
  --pm <manager>     Package manager: pnpm, npm, yarn, bun
  -h, --help         Show this help
  -v, --version      Show the version
```

The scaffolder copies the template, renames the project, and installs
dependencies. Afterwards:

```bash
cd my-app
mkdir -p db/data          # SQLite lives here
cp .env.example .env      # set JWT_SECRET and PEPPER
pnpm run db:migrate
pnpm run db:seed          # optional admin@example.com / admin12345
pnpm run dev
```

Open <http://localhost:3000/doc-ui>.

## How it is built

`template/` is generated from the app at the repository root by
`scripts/prepare-template.js` when the package is installed and before packing.
Do not edit `template/` directly; change the app and repack.
