import type { ApiItem, TagDef } from '../../shared/types'
import { domainOf } from '../../shared/url'
import { highlight } from '../lib/highlight'
import { Favicon } from './Favicon'
import { Icon } from './Icon'

interface CardProps {
  item: ApiItem
  density: 'comfortable' | 'compact' | 'list'
  selected: boolean
  terms: string[]
  tagDefs: TagDef[]
  onSelect: (item: ApiItem) => void
  onOpenDetail: (item: ApiItem) => void
  onCopy: (item: ApiItem) => void
  onTag: (tag: string) => void
  onDomain: (domain: string) => void
  onUnsafeView: () => void
}

function tagLabel(id: string, defs: TagDef[]): string {
  return defs.find((def) => def.id === id)?.label ?? id
}

export function Card({
  item,
  density,
  selected,
  terms,
  tagDefs,
  onSelect,
  onOpenDetail,
  onCopy,
  onTag,
  onDomain,
  onUnsafeView,
}: CardProps) {
  const domain = domainOf(item.url)
  const tags = item.tags.filter((tag) => tag.confidence >= 0.55).slice(0, 3)
  const starred = item.flags.includes('starred') || item.flags.includes('featured')

  return (
    <article
      className={`card card-${density}${selected ? ' is-selected' : ''}${
        item.unsafe ? ' is-unsafe' : ''
      }`}
      id={`link-${item.id}`}
      data-item-id={item.id}
      tabIndex={-1}
      onMouseDown={() => onSelect(item)}
      onFocus={() => onSelect(item)}
    >
      <div className="card-top">
        <Favicon domain={domain} unsafe={Boolean(item.unsafe)} size={density === 'list' ? 26 : 30} />
        <div className="card-heading">
          <button
            type="button"
            className="card-title"
            onClick={() => onOpenDetail(item)}
            title={`View details for ${item.title}`}
          >
            {highlight(item.title, terms)}
          </button>
          <div className="card-subline">
            <button
              type="button"
              className="domain-link"
              onClick={(event) => {
                event.stopPropagation()
                onDomain(domain)
              }}
              title={`Filter to ${domain}`}
            >
              {domain}
            </button>
            {starred ? (
              <span className="card-star" title="FMHY editor's pick">
                <Icon name={item.flags.includes('featured') ? 'spark' : 'star'} size={12} />
              </span>
            ) : null}
            {item.unsafe ? (
              <button
                type="button"
                className="unsafe-inline"
                onClick={(event) => {
                  event.stopPropagation()
                  onUnsafeView()
                }}
                title={`Matches unsafe blocklist entry: ${item.unsafe}`}
              >
                <Icon name="warning" size={12} />
                Blocklisted
              </button>
            ) : null}
          </div>
        </div>
        <a
          className="card-open"
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${item.title} in a new tab`}
          title="Open in new tab"
        >
          <Icon name="external" size={16} />
        </a>
      </div>

      {item.desc ? <p className="card-desc">{highlight(item.desc, terms)}</p> : null}

      <div className="card-foot">
        <div className="card-tags">
          {tags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              className="tag"
              onClick={(event) => {
                event.stopPropagation()
                onTag(tag.id)
              }}
              title={`Filter by ${tagLabel(tag.id, tagDefs)}`}
            >
              {tagLabel(tag.id, tagDefs)}
            </button>
          ))}
          {item.aliases.length > 0 ? (
            <span
              className="alias-count"
              title={item.aliases.map((alias) => alias.url).join('\n')}
            >
              <Icon name="link" size={11} />+{item.aliases.length}
            </span>
          ) : null}
        </div>
        <div className="card-actions">
          <button
            type="button"
            className="icon-button small"
            onClick={(event) => {
              event.stopPropagation()
              onOpenDetail(item)
            }}
            aria-label={`View details for ${item.title}`}
            title="View details"
          >
            <Icon name="info" size={15} />
          </button>
          <a
            className="icon-button small list-open"
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${item.title} in a new tab`}
            title="Open in new tab"
          >
            <Icon name="external" size={15} />
          </a>
          <button
            type="button"
            className="icon-button small"
            onClick={(event) => {
              event.stopPropagation()
              onCopy(item)
            }}
            aria-label={`Copy link to ${item.title}`}
            title="Copy link (c)"
          >
            <Icon name="copy" size={15} />
          </button>
        </div>
      </div>
    </article>
  )
}
