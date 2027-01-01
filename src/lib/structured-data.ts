import { SITE, SOCIALS } from "@consts"
import { personalInfo, skills } from "@lib/cv-data"
import type { SearchableEntry } from "@lib/content"

type JsonLd = Record<string, unknown>

const PERSON_ID = "/#person"
const WEBSITE_ID = "/#website"

const COLLECTION_NAMES = { blog: "Blog", work: "Work" } as const

function absolute(path: string, site: URL) {
  return new URL(path, site).href
}

function person(site: URL): JsonLd {
  return {
    "@type": "Person",
    "@id": absolute(PERSON_ID, site),
    name: personalInfo.name,
    url: absolute("/", site),
    image: absolute("/profile.webp", site),
    jobTitle: personalInfo.role,
    description: SITE.DESCRIPTION,
    knowsAbout: skills.flatMap(({ tech }) => tech.split(", ")),
    sameAs: SOCIALS.map(({ HREF }) => HREF).filter((href) => href.startsWith("https://")),
  }
}

function graph(...nodes: JsonLd[]): JsonLd {
  return { "@context": "https://schema.org", "@graph": nodes }
}

/** Home page: who the site is about, linked to their public profiles. */
export function homeStructuredData(site: URL): JsonLd {
  return graph(
    {
      "@type": "WebSite",
      "@id": absolute(WEBSITE_ID, site),
      url: absolute("/", site),
      name: SITE.NAME,
      description: SITE.DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": absolute(PERSON_ID, site) },
    },
    person(site),
  )
}

/** About page: a profile page whose subject is the same person as on the home page. */
export function profileStructuredData(site: URL): JsonLd {
  return graph(
    {
      "@type": "ProfilePage",
      url: absolute("/about/", site),
      inLanguage: "en",
      mainEntity: { "@id": absolute(PERSON_ID, site) },
    },
    person(site),
  )
}

/** Blog posts and project write-ups, with breadcrumbs back to their listing page. */
export function articleStructuredData(entry: SearchableEntry, site: URL): JsonLd {
  const { collection, id, data } = entry
  const listingUrl = absolute(`/${collection}/`, site)
  const url = absolute(`/${collection}/${id}/`, site)

  return graph(
    {
      "@type": collection === "blog" ? "BlogPosting" : "Article",
      headline: data.title,
      description: data.summary,
      url,
      mainEntityOfPage: url,
      image: absolute("/og-image.webp", site),
      datePublished: data.date.toISOString(),
      inLanguage: "en",
      keywords: data.tags,
      author: {
        "@type": "Person",
        "@id": absolute(PERSON_ID, site),
        name: personalInfo.name,
        url: absolute("/", site),
      },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: absolute("/", site) },
        { "@type": "ListItem", position: 2, name: COLLECTION_NAMES[collection], item: listingUrl },
        { "@type": "ListItem", position: 3, name: data.title, item: url },
      ],
    },
  )
}
