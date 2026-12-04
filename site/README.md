# Polymatica Site

Marketing website for Polymatica, built with Next.js (App Router), React, and Tailwind CSS.

## Prerequisites

- [Node.js](https://nodejs.org) 20 or newer
- [pnpm](https://pnpm.io) (the repository includes a `pnpm-lock.yaml`)

Install pnpm if needed:

```sh
npm install -g pnpm
```

## Install dependencies

From the `site` directory:

```sh
pnpm install
```

## Run in development

```sh
pnpm dev
```

This starts the Next.js dev server with Turbopack at [http://localhost:3000](http://localhost:3000). Changes to files in `app/` and `components/` reload automatically.

## Build and run for production

```sh
pnpm build
pnpm start
```

`pnpm build` creates an optimized production build in `.next/`, and `pnpm start` serves it at [http://localhost:3000](http://localhost:3000) (set `PORT` to use a different port).

## Project structure

- `app/layout.tsx` — root layout, header, and site metadata
- `app/page.tsx` — landing page
- `app/request-form.tsx` — access request form
- `app/globals.css` — global styles and Tailwind setup
- `app/icon.png` / `public/icon.png` — favicon and header logo (black and white)
- `components/ui/` — shared UI components
- `lib/` — utility helpers

## Notes

- There are no environment variables required to run the site.
- The header logo is served from `public/icon.png`; replace that file to change the logo.
