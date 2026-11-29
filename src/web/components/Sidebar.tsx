import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import type { CategoryNode } from '../../shared/types'
import { formatNumber } from '../lib/format'
import { categoryKey } from '../lib/urlState'
import { Icon } from './Icon'

interface SidebarProps {
  categories: CategoryNode[]
  total: number
  unsafeCount: number
  activeCat: string[] | null
  unsafeActive: boolean
  startActive: boolean
  onSelectCat: (path: string[] | null) => void
  onUnsafe: () => void
  onStart: () => void
  onClose?: () => void
}

const GROUP_ORDER = ['Start Here', 'Wiki', 'Tools', 'More']

interface TreeRowProps {
  node: CategoryNode
  depth: number
  activeKey: string | null
  expanded: Set<string>
  onToggle: (key: string) => void
  onSelect: (node: CategoryNode) => void
}

function TreeRow({ node, depth, activeKey, expanded, onToggle, onSelect }: TreeRowProps) {
  const key = categoryKey(node.path) ?? node.label
  const isOpen = expanded.has(key)
  const hasChildren = node.children.length > 0
  const isActive = activeKey === key

  return (
    <li className="tree-node">
      <div
        className={`tree-row${isActive ? ' is-active' : ''}`}
        style={{ '--depth': String(depth) } as CSSProperties}
      >
        {hasChildren ? (
          <button
            type="button"
            className={`tree-toggle${isOpen ? ' is-open' : ''}`}
            onClick={() => onToggle(key)}
            aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${node.label}`}
            aria-expanded={isOpen}
          >
            <Icon name="chevron-right" size={12} />
          </button>
        ) : (
          <span className="tree-toggle-spacer" aria-hidden="true" />
        )}
        <button
          type="button"
          className="tree-label"
          onClick={() => onSelect(node)}
          aria-current={isActive ? 'page' : undefined}
        >
          <span className="tree-label-text">{node.label}</span>
          <span className="tree-count">{formatNumber(node.count)}</span>
        </button>
      </div>
      {hasChildren && isOpen ? (
        <ul className="tree-children">
          {node.children.map((child) => (
            <TreeRow
              key={categoryKey(child.path) ?? child.label}
              node={child}
              depth={depth + 1}
              activeKey={activeKey}
              expanded={expanded}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export function Sidebar({
  categories,
  total,
  unsafeCount,
  activeCat,
  unsafeActive,
  startActive,
  onSelectCat,
  onUnsafe,
  onStart,
  onClose,
}: SidebarProps) {
  const activeKey = categoryKey(activeCat)
  const groups = useMemo(() => {
    const map = new Map<string, CategoryNode[]>()
    for (const node of categories) {
      const list = map.get(node.group) ?? []
      list.push(node)
      map.set(node.group, list)
    }
    return GROUP_ORDER.filter((group) => group !== 'Start Here')
      .map((group) => ({ group, nodes: map.get(group) ?? [] }))
      .filter((entry) => entry.nodes.length > 0)
  }, [categories])

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    if (!activeCat || activeCat.length === 0) return
    setExpanded((previous) => {
      const next = new Set(previous)
      for (let length = 1; length < activeCat.length; length += 1) {
        next.add(activeCat.slice(0, length).join('\u001f'))
      }
      next.add(activeCat.join('\u001f'))
      return next
    })
  }, [activeCat])

  const toggle = (key: string): void => {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const choose = (node: CategoryNode): void => {
    onSelectCat(node.path)
    if (node.children.length > 0) {
      const key = categoryKey(node.path)
      if (key) {
        setExpanded((previous) => {
          if (previous.has(key)) return previous
          const next = new Set(previous)
          next.add(key)
          return next
        })
      }
    }
    onClose?.()
  }

  return (
    <aside className="sidebar" aria-label="Categories">
      <div className="sidebar-head">
        <span className="eyebrow">Browse</span>
        <div className="sidebar-head-actions">
          <button
            type="button"
            className="icon-button tiny"
            onClick={() => setExpanded(new Set())}
            title="Collapse all"
            aria-label="Collapse all categories"
          >
            <Icon name="chevron-down" size={13} />
          </button>
          {onClose ? (
            <button
              type="button"
              className="icon-button tiny drawer-close"
              onClick={onClose}
              aria-label="Close categories"
            >
              <Icon name="close" size={15} />
            </button>
          ) : null}
        </div>
      </div>

      <nav className="sidebar-nav">
        <ul className="sidebar-pinned">
          <li>
            <button
              type="button"
              className={`nav-row${activeCat === null && !unsafeActive && !startActive ? ' is-active' : ''}`}
              onClick={() => {
                onSelectCat(null)
                onClose?.()
              }}
            >
              <span className="nav-icon">
                <Icon name="globe" size={15} />
              </span>
              <span className="nav-label">All links</span>
              <span className="tree-count">{formatNumber(total)}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`nav-row${startActive ? ' is-active' : ''}`}
              onClick={() => {
                onStart()
                onClose?.()
              }}
            >
              <span className="nav-icon accent">
                <Icon name="spark" size={14} />
              </span>
              <span className="nav-label">Start Here</span>
              <span className="tree-count">{formatNumber(categories.length)}</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className={`nav-row nav-unsafe${unsafeActive ? ' is-active' : ''}`}
              onClick={() => {
                onUnsafe()
                onClose?.()
              }}
            >
              <span className="nav-icon">
                <Icon name="warning" size={15} />
              </span>
              <span className="nav-label">Unsafe / Avoid</span>
              <span className="tree-count">{formatNumber(unsafeCount)}</span>
            </button>
          </li>
        </ul>

        {groups.map(({ group, nodes }) => (
          <section className="tree-group" key={group}>
            <h2 className="tree-group-title">{group}</h2>
            <ul className="tree-root">
              {nodes.map((node) => (
                <TreeRow
                  key={categoryKey(node.path) ?? node.label}
                  node={node}
                  depth={0}
                  activeKey={activeKey}
                  expanded={expanded}
                  onToggle={toggle}
                  onSelect={choose}
                />
              ))}
            </ul>
          </section>
        ))}
      </nav>

      <div className="sidebar-footer">
        <a href="https://fmhy.net" target="_blank" rel="noreferrer" className="attrib-link">
          Data from FMHY <Icon name="external" size={11} />
        </a>
        <span>
          <a
            href="https://github.com/fmhy/edit/blob/main/docs/.vitepress/LICENSE"
            target="_blank"
            rel="noreferrer"
          >
            Apache-2.0
          </a>{' '}
          · local mirror
        </span>
      </div>
    </aside>
  )
}
