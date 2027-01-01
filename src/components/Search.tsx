import { createMemo, createSignal } from "solid-js"
import Fuse from "fuse.js"
import ArrowCard from "@components/ArrowCard"
import SearchBar from "@components/SearchBar"
import type { SearchEntry } from "../types"

type Props = {
  data: SearchEntry[]
}

export default function Search(props: Props) {
  const [query, setQuery] = createSignal("")

  const fuse = createMemo(() => new Fuse(props.data, {
    keys: ["id", "data.title", "data.summary", "data.tags"],
    includeMatches: true,
    minMatchCharLength: 2,
    // Match anywhere in the text; by default Fuse only looks near the start of a field.
    ignoreLocation: true,
    threshold: 0.2,
  }))

  const results = createMemo<SearchEntry[]>(() =>
    query().length < 2 ? [] : fuse().search(query()).map((result) => result.item)
  )

  const onSearchInput = (e: Event) => {
    const target = e.target as HTMLInputElement
    setQuery(target.value)
  }

  return (
    <div class="flex flex-col">
      <SearchBar onSearchInput={onSearchInput} query={query} setQuery={setQuery} placeholderText="What are you looking for?" />

      {(query().length >= 2 && results().length >= 1) && (
        <div class="mt-12">
          <div class="text-sm uppercase mb-2">
            Found {results().length} results for {`'${query()}'`}
          </div>
          <ul class="flex flex-col gap-3">
            {results().map(result => (
              <li>
                <ArrowCard entry={result} pill={true} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {(query().length >= 2 && results().length === 0) && (
        <p class="mt-12 text-sm" role="status">
          No results found for {`'${query()}'`}
        </p>
      )}
    </div>
  )
}