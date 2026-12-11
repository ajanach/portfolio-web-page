import { defineConfig, passthroughImageService } from "astro/config"
import sitemap from "@astrojs/sitemap"
import solidJs from "@astrojs/solid-js"
import tailwindcss from "@tailwindcss/vite"
import inlineScriptCspHashes from "./integrations/inline-script-csp-hashes.mjs"

// https://astro.build/config
export default defineConfig({
  site: "https://janach.cloud",
  compressHTML: true,
  security: {
    // GitHub Pages cannot send headers, so Astro emits the policy as a <meta> tag.
    csp: {
      algorithm: "SHA-256",
      directives: [
        "default-src 'self'",
        "img-src 'self' data: https: blob:",
        "font-src 'self'",
        "connect-src 'self' data: blob: https://cloud.umami.is https://gateway.umami.is https://*.umami.dev https://formspree.io https://challenges.cloudflare.com https://*.challenges.cloudflare.com",
        "frame-src 'self' https://challenges.cloudflare.com https://*.challenges.cloudflare.com",
        "worker-src 'self' blob: https://challenges.cloudflare.com https://*.challenges.cloudflare.com",
        "base-uri 'self'",
        "object-src 'none'",
        "upgrade-insecure-requests",
      ],
      scriptDirective: {
        resources: [
          "'self'",
          "https://cloud.umami.is",
          "https://challenges.cloudflare.com",
          "https://*.challenges.cloudflare.com",
        ],
      },
      // Shiki code blocks, Mermaid SVGs and tsParticles rely on inline styles.
      styleDirective: {
        resources: ["'self'", "'unsafe-inline'"],
      },
    },
  },
  image: {
    service: passthroughImageService()
  },
  integrations: [
    sitemap(), 
    solidJs({
      exclude: ["**/CVDocument.tsx"]
    }),
    // Must run after the other integrations so every inline script is in the final HTML.
    inlineScriptCspHashes(),
  ],
  vite: {
    plugins: [tailwindcss()],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                // tsParticles v4 lazy-loads its core and plugins via import(); keeping them
                // in one chunk avoids a request waterfall before the background appears.
                name: "particles",
                test: /[\\/]node_modules[\\/]@tsparticles[\\/]|[\\/]src[\\/]scripts[\\/]particles\.ts$/,
              },
            ],
          },
        },
      },
    },
  },
})