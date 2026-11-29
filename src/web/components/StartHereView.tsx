import { useState } from 'react'
import type { CategoryNode } from '../../shared/types'
import { formatNumber } from '../lib/format'
import { Icon } from './Icon'

interface StartHereViewProps {
  categories: CategoryNode[]
  total: number
  unsafeCount: number
  onSelectCat: (path: string[]) => void
  onAllLinks: () => void
  onSearch: (query: string) => void
  onUnsafe: () => void
}

const GROUP_ORDER = ['Wiki', 'Tools', 'More']

const DESCRIPTIONS: Record<string, string> = {
  privacy: 'Block ads, trackers and the other nasty parts of the web.',
  ai: 'Models, clients, learning resources and everyday AI tools.',
  video: 'Stream, download and organise films, TV and anime.',
  audio: 'Music, podcasts, radio, ripping and listening tools.',
  gaming: 'Games, repacks, emulation, mods and launchers.',
  reading: 'Books, comics, manga, audiobooks and reading tools.',
  downloading: 'File hosts, download managers and direct-download resources.',
  torrenting: 'Clients, trackers, torrent sites and safety notes.',
  educational: 'Courses, textbooks, papers and learning platforms.',
  mobile: 'Android and iOS apps, APKs, patchers and mobile tools.',
  'linux-macos': 'Desktop software and resources for Linux and macOS.',
  'non-english': 'Content and communities in languages other than English.',
  misc: 'Food, travel, news, shopping, fun sites and useful oddities.',
  'system-tools': 'Utilities for Windows, system cleanup, startup and repair.',
  'file-tools': 'File managers, recovery, conversion and host tools.',
  'internet-tools': 'Browsers, search, feeds, privacy and web utilities.',
  'social-media-tools': 'Clients, frontends and tools for social platforms.',
  'text-tools': 'Editors, translators, OCR, writing and text utilities.',
  'gaming-tools': 'Launchers, saves, mods, controllers and optimisation.',
  'image-tools': 'Editors, upscalers, stock images and image utilities.',
  'video-tools': 'Editors, recorders, players and video utilities.',
  'developer-tools': 'Development, APIs, self-hosting and engineering resources.',
  storage: 'Cloud storage, file sync and backup services.',
  'beginners-guide': 'The short version: start here if the directory feels large.',
  sandbox: 'Experimental entries that do not fit a category yet.',
}

export function StartHereView({
  categories,
  total,
  unsafeCount,
  onSelectCat,
  onAllLinks,
  onSearch,
  onUnsafe,
}: StartHereViewProps) {
  const [query, setQuery] = useState('')
  const groups = GROUP_ORDER.map((group) => ({
    group,
    nodes: categories.filter((node) => node.group === group),
  })).filter((entry) => entry.nodes.length > 0)

  let cursor = 0

  return (
    <div className="start-pane">
      <section className="start-hero">
        <span className="eyebrow">Start Here</span>
        <h2>
          The whole directory,
          <br />
          <em>indexed locally.</em>
        </h2>
        <p>
          {formatNumber(total)} links across {categories.length} categories, stored on this machine.
          Every card below opens a local view — no fmhy.net redirects, no sign-up, no cloud.
        </p>
        <form
          className="start-search"
          onSubmit={(event) => {
            event.preventDefault()
            onSearch(query)
          }}
        >
          <Icon name="search" size={17} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${formatNumber(total)} local links`}
            aria-label="Search the local index"
          />
          <button type="submit" className="button primary small">
            Search
          </button>
        </form>
        <div className="start-actions">
          <button type="button" className="button" onClick={onAllLinks}>
            <Icon name="globe" size={14} />
            Browse all links
          </button>
          <button type="button" className="button ghost start-unsafe-action" onClick={onUnsafe}>
            <Icon name="warning" size={14} />
            Unsafe / Avoid
            <span>{formatNumber(unsafeCount)}</span>
          </button>
        </div>
      </section>

      {groups.map(({ group, nodes }) => (
        <section className="start-group" key={group}>
          <div className="start-group-head">
            <h3>{group}</h3>
            <span>{nodes.length} categories</span>
          </div>
          <div className="start-grid">
            {nodes.map((node) => {
              cursor += 1
              const description =
                DESCRIPTIONS[node.file] ?? `Browse ${node.label.toLowerCase()} in the local index.`
              return (
                <button
                  type="button"
                  className="start-card"
                  key={`${node.file}-${node.label}`}
                  onClick={() => onSelectCat(node.path)}
                >
                  <span className="start-index">{String(cursor).padStart(2, '0')}</span>
                  <span className="start-card-body">
                    <span className="start-card-title">{node.label}</span>
                    <span className="start-card-desc">{description}</span>
                  </span>
                  <span className="start-card-foot">
                    <span className="start-count">{formatNumber(node.count)} links</span>
                    <span className="start-open">
                      <Icon name="arrow-right" size={15} />
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ))}

      <p className="start-note">
        <Icon name="database" size={13} />
        Everything is read from the local SQLite snapshot. The attribution links in the footer are
        the only outbound fmhy.net links in the app chrome.
      </p>
    </div>
  )
}
