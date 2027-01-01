import { createHash } from "node:crypto"
import { readdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

// JSON-LD blocks are data, not executable scripts, so CSP does not apply to them.
const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)(?![^>]*\btype="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g
const CSP_META = /(<meta http-equiv="content-security-policy" content=")([^"]*)(">)/i
const CHARSET_META = /<meta charset="[^"]*">/i
const SCRIPT_SRC = /(^|;\s*)script-src ([^;]*)/

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* htmlFiles(path)
    else if (entry.name.endsWith(".html")) yield path
  }
}

function sha256(source) {
  return `'sha256-${createHash("sha256").update(source, "utf8").digest("base64")}'`
}

/**
 * Astro's `security.csp` only hashes the scripts it processes and bundles. This adds
 * hashes for the remaining inline scripts (`is:inline`, `define:vars`, framework
 * hydration snippets) to each page's CSP meta so `script-src` needs no 'unsafe-inline'.
 * It also moves the meta right after `<meta charset>`: a meta CSP only applies to
 * content after it, and Astro emits it at the end of <head>.
 */
export default function inlineScriptCspHashes() {
  return {
    name: "inline-script-csp-hashes",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        let pages = 0
        let added = 0
        for await (const file of htmlFiles(fileURLToPath(dir))) {
          const html = await readFile(file, "utf8")
          const meta = html.match(CSP_META)
          if (!meta) {
            throw new Error(`No CSP meta tag found in ${file}; is security.csp enabled?`)
          }
          if (!CHARSET_META.test(html)) {
            throw new Error(`No <meta charset> found in ${file}`)
          }
          const scriptSrc = meta[2].match(SCRIPT_SRC)
          if (!scriptSrc) {
            throw new Error(`No script-src directive in the CSP of ${file}`)
          }
          const missing = new Set()
          for (const [, source] of html.matchAll(INLINE_SCRIPT)) {
            const hash = sha256(source)
            if (source && !scriptSrc[2].includes(hash)) missing.add(hash)
          }
          const policy = missing.size
            ? meta[2].replace(
                SCRIPT_SRC,
                (_, prefix, sources) => `${prefix}script-src ${sources.trim()} ${[...missing].join(" ")}`,
              )
            : meta[2]
          const cspMeta = meta[1] + policy + meta[3]
          const updated = html
            .replace(CSP_META, "")
            .replace(CHARSET_META, (charset) => charset + cspMeta)
          await writeFile(file, updated)
          pages++
          added += missing.size
        }
        logger.info(`Added ${added} inline script hashes to the CSP of ${pages} pages`)
      },
    },
  }
}
