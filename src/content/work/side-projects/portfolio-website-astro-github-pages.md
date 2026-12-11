---
title: "Portfolio Website: Astro Framework with GitHub Pages Deployment"
summary: "Modern portfolio website built with Astro framework and customized Astro Sphere template, deployed to GitHub Pages via automated GitHub Actions CI/CD pipeline."
date: "2026-01-10"
tags:
  - Side Projects
draft: false
demoUrl: ""
repoUrl: ""
---

## Timeline and Details

| Start date | Migration date | Status | Associated with |
|------------|----------------|--------|-----------------|
| March 2023 | January 2026 | Active (ongoing) | Personal Portfolio |

## Overview

This project represents a significant evolution of my personal digital presence, transitioning from a basic Hugo-based static site to a dynamic, high-performance web application built with the **Astro** framework. 

The primary motivation for this migration was to leverage Astro's "Island Architecture" for superior performance and to gain finer control over the UI/UX using modern component-based development. I utilized the "Astro Sphere" template as a foundation but heavily customized it to align with my "dark mode" aesthetic and professional branding, including a custom terminal emulator component.

The entire deployment workflow is automated using **GitHub Actions**, ensuring that every commit to the `main` branch is instantly built, verified, and deployed to **GitHub Pages**.

## Technical Architecture

### Frontend Stack
- **Astro 7**: Static site generation with Island Architecture, shipping zero JavaScript by default and hydrating only interactive islands.
- **SolidJS 2**: Powers reactive client-side search and tag filtering on `/work`, `/blog`, and `/search` with Fuse.js.
- **Tailwind CSS 4**: CSS-first configuration (`@theme`, `@plugin`, `@custom-variant`) with `@tailwindcss/typography` for article prose.
- **TypeScript**: Strict type checking (`astro check`) across components, content schemas, and scripts.
- **Astro Content Layer**: Type-safe Markdown collections (`work`, `blog`, `legal`) with Zod schema validation.
- **Interactive Visuals**: Self-hosted **tsParticles 4** background bundled into a single chunk and **Mermaid 12** architecture diagrams with pan, zoom, and fullscreen controls.

### Build-Time Automation & Security
- **Build-Time CV PDF**: Generated automatically during `npm run build` from `src/lib/cv-data.ts` using `@react-pdf/renderer` and `sharp` (single source of truth shared with the About page and Terminal).
- **Strict Content Security Policy (CSP)**: Built with Astro's `security.csp` and a custom post-build integration (`integrations/inline-script-csp-hashes.mjs`) that hashes every inline script with SHA-256, eliminating `'unsafe-inline'` from `script-src`.
- **Web Performance**: WOFF2 self-hosted fonts, deferred module scripts, and zero-CLS diagram placeholders.

### Deployment Pipeline
- **Hosting**: GitHub Pages (Static Hosting)
- **CI/CD**: GitHub Actions with pinned **Node.js 24** (`.nvmrc`) and **Dependabot** for weekly npm and GitHub Actions updates
- **Custom Domain**: Configured via GitHub Pages with custom domain (`janach.cloud`)
- **Automation**: PR build checks (without deploying), push-to-`main` deploys, and a daily scheduled rebuild to keep the build-time UptimeRobot status in the footer current.

## GitHub Actions CI/CD Pipeline

The workflow in `.github/workflows/deploy.yml` validates pull requests against `main` and deploys on pushes to `main`, manual dispatch, and a daily schedule.

**Key Steps:**
1. **Checkout**: Pulls the latest code using `actions/checkout@v7`.
2. **Setup Node**: Configures Node.js from `.nvmrc` (Node 24) with npm caching via `actions/setup-node@v7`.
3. **Install**: Runs `npm ci` for a clean, reproducible install from `package-lock.json`.
4. **Build**: Runs `npm run build` (CV PDF generation → `astro check` → `astro build` → CSP inline-script hashing).
5. **Verify CV PDF**: Asserts `./dist/Antonio_Janach_CV.pdf` exists and stays under the 500 KB limit.
6. **Deploy**: Uploads `./dist` and deploys to GitHub Pages (skipped on pull requests), with write permissions scoped strictly to the `deploy` job.

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]
  schedule:
    # Daily rebuild keeps the build-time UptimeRobot status in the footer current.
    - cron: "17 4 * * *"
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  # PR builds get their own group and are superseded by newer commits; Pages
  # deployments queue instead of being cancelled mid-flight.
  group: ${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || 'pages' }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - name: Checkout
        uses: actions/checkout@v7

      - name: Setup Node
        uses: actions/setup-node@v7
        with:
          node-version-file: ".nvmrc"
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Build
        run: |
           npm run build

      - name: Verify CV PDF
        run: |
          test -f ./dist/Antonio_Janach_CV.pdf
          SIZE=$(stat -c%s ./dist/Antonio_Janach_CV.pdf)
          echo "PDF size: ${SIZE} bytes"
          if [ "$SIZE" -gt 524288 ]; then
            echo "ERROR: PDF exceeds 500KB limit (${SIZE} bytes)"
            exit 1
          fi
          echo "PDF size OK: ${SIZE} bytes"

      - name: Upload artifact
        if: github.event_name != 'pull_request'
        uses: actions/upload-pages-artifact@v5
        with:
          path: ./dist

  deploy:
    if: github.event_name != 'pull_request'
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    permissions:
      pages: write
      id-token: write
    runs-on: ubuntu-latest
    timeout-minutes: 10
    needs: build
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v5
```

## Customizations & Features

**Template Modifications**:
- Dark mode glassmorphism aesthetic with custom color scheme and professional branding
- Custom Zsh-like interactive terminal emulator (`Cmd+K`) with commands (`help`, `neofetch`, `status`, navigation)
- Interactive Mermaid diagram viewer with pan, zoom, fullscreen (including iOS fallback), and source copy
- Contact form with Formspree delivery and Cloudflare Turnstile protection
- Build-time UptimeRobot status integration in the footer and terminal

**Performance & Security Optimizations**:
- Zero JavaScript by default via Astro Islands, with SSR-rendered search/project lists in SolidJS 2
- Strict hash-based CSP (`script-src` without `'unsafe-inline'`) generated automatically at build time
- Self-hosted WOFF2 fonts and single-chunk bundled tsParticles background
- Automated weekly dependency updates via Dependabot with grouped PRs and CI build validation

**Content Management**:
- Type-safe Astro Content Layer for `work`, `blog`, and `legal` collections
- Single source of truth (`src/lib/cv-data.ts`) driving the About page, Terminal, and generated CV PDF
- Client-side fuzzy search (Fuse.js) and dynamic tag filtering
- Automated sitemap and RSS feed generation

## Tech Stack

**Frontend**: Astro 7, SolidJS 2, TypeScript, Tailwind CSS 4  
**Visuals & PDF**: Mermaid 12, tsParticles 4, `@react-pdf/renderer`, Sharp  
**Content**: Markdown, Astro Content Layer, Fuse.js  
**Deployment & Automation**: GitHub Actions, GitHub Pages, Dependabot  
**Tooling**: Node.js 24 (`.nvmrc`), npm, Git

## Skills Demonstrated

Astro framework, static site generation, SolidJS, TypeScript, Tailwind CSS, Content Security Policy (CSP), CI/CD pipeline design, GitHub Actions, Dependabot automation, build-time PDF generation, responsive web design, performance optimization, Git workflow, content management systems

## Key Features

- High performance with Astro 7 Island Architecture and SSR SolidJS 2 islands
- Fully customized dark mode design with glassmorphism UI
- Automated CI/CD pipeline with PR verification, daily rebuilds, and CV PDF size checks
- Strict build-time SHA-256 Content Security Policy
- Interactive terminal emulator (`Cmd+K`) and pan/zoom Mermaid diagram viewer
- Single-source-of-truth CV data shared between the web UI and build-time PDF
- Zero-config GitHub Pages hosting with custom domain (`janach.cloud`), sitemap, and RSS feed
