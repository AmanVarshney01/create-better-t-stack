# Better-T-Stack Website

This is the official documentation website for Better-T-Stack, built with TanStack Start and Fumadocs.

## Getting Started

From the repository root:

```bash
bun install --frozen-lockfile
bun run build:cli
bun dev:web
```

Set `VITE_CONVEX_URL` in `apps/web/.env.local` to the Convex deployment URL.

Open [http://localhost:3333](http://localhost:3333) with your browser to see the site.

## Cloudflare Workers

Alchemy manages the Cloudflare Worker defined in `apps/web/alchemy.run.ts`.
Run `bun run alchemy profile edit` from `apps/web` to configure the Cloudflare
account. Set `VITE_CONVEX_URL` to the public Convex deployment URL in the build
environment. Alchemy embeds it in the client bundle.

Deploy to a staging Worker first:

```bash
bun run --filter web deploy --stage staging
```

To load the URL from `apps/web/.env.local`, pass `--env-file .env.local`.

Check the `websiteUrl` output before the production cutover. Set `BTS_WEB_DOMAIN`
to `better-t-stack.dev` when deploying the production stage to install the
Worker routes for the canonical hostname and its www redirect:

```bash
BTS_WEB_DOMAIN=better-t-stack.dev bun run --filter web deploy --stage production
```

Both hostnames use proxied AAAA records pointing to the originless placeholder `100::`.

## Project Structure

- `/src/routes` - TanStack Router route definitions
- `/src/app` - Pages, layouts, and HTTP handlers
- `/content/docs` - Documentation content in MDX format
- `/public` - Static assets

## Contributing to Documentation

To add or modify documentation:

1. Edit the appropriate MDX files in the `content/docs` directory
2. Run the development server to preview your changes
3. Submit a pull request with your updates

## Learn More

To learn more about the technologies used in this website:

- [TanStack Start documentation](https://tanstack.com/start/latest)
- [Fumadocs](https://fumadocs.vercel.app) - The documentation framework used
- [Better-T-Stack](https://better-t-stack.dev) - Main project site
