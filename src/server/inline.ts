/** Small deterministic markdown inline scanner. No HTML, no regex roulette. */

export type InlineToken =
  | { type: 'text'; text: string; start: number; end: number }
  | { type: 'link'; text: string; dest: string; start: number; end: number }
  | { type: 'image'; text: string; dest: string; start: number; end: number }
  | { type: 'code'; text: string; start: number; end: number }

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  star: '⭐',
}

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]+);/gi, (whole, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1]?.toLowerCase() === 'x'
      const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10)
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code)
        } catch {
          return whole
        }
      }
      return whole
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole
  })
}

const INVISIBLE = /\u2060|\u200B|\u200C|\u200D|\uFEFF/g

/** Strip markdown emphasis, escapes, invisible chars and entities from a text run. */
export function cleanText(input: string): string {
  const decoded = decodeEntities(input)
    .replace(INVISIBLE, '')
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
    .replace(/[\uFE0F\u20E3]/g, '')
  let out = ''
  for (let i = 0; i < decoded.length; i += 1) {
    const ch = decoded[i]
    if (ch === undefined) break
    if (ch === '\\' && decoded[i + 1] !== undefined) {
      out += decoded[i + 1]
      i += 1
      continue
    }
    if (ch === '*' || ch === '_' || ch === '~') {
      if (decoded[i + 1] === ch) i += 1
      continue
    }
    out += ch
  }
  return out.replace(/\s+/g, ' ').trim()
}

function findClosing(text: string, start: number, open: string, close: string): number {
  let depth = 1
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '\\') {
      i += 1
      continue
    }
    if (ch === open) depth += 1
    else if (ch === close) {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

/** Parse a markdown destination starting just after `(`. */
function parseDestination(text: string, start: number): { dest: string; end: number } | null {
  let i = start
  while (i < text.length && /\s/.test(text[i] ?? '')) i += 1
  if (i >= text.length) return null

  let dest = ''
  if (text[i] === '<') {
    const close = text.indexOf('>', i + 1)
    if (close === -1) return null
    dest = text.slice(i + 1, close)
    i = close + 1
  } else {
    let depth = 0
    let built = ''
    for (; i < text.length; i += 1) {
      const ch = text[i]
      if (ch === undefined) break
      if (ch === '\\' && text[i + 1] !== undefined) {
        built += text[i + 1]
        i += 1
        continue
      }
      if (ch === '(') {
        depth += 1
        built += ch
        continue
      }
      if (ch === ')') {
        if (depth === 0) break
        depth -= 1
        built += ch
        continue
      }
      if (/\s/.test(ch) && depth === 0) break
      built += ch
    }
    dest = built.trim()
  }

  while (i < text.length && /\s/.test(text[i] ?? '')) i += 1
  // Optional markdown link title: (url "Title") or (url 'Title').
  const quote = text[i]
  if (quote === '"' || quote === "'" || quote === '(') {
    const closer = quote === '(' ? ')' : quote
    const close = text.indexOf(closer, i + 1)
    if (close !== -1) i = close + 1
  }
  while (i < text.length && /\s/.test(text[i] ?? '')) i += 1
  if (text[i] !== ')') return null

  return { dest: dest.trim(), end: i + 1 }
}

/** Parse links, images and inline code out of one markdown line. */
export function parseInline(raw: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let text = ''

  const flush = (end: number): void => {
    if (text) {
      tokens.push({ type: 'text', text, start: end - text.length, end })
      text = ''
    }
  }

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]

    if (ch === '\\' && raw[i + 1] !== undefined) {
      text += raw[i + 1]
      i += 1
      continue
    }

    if (ch === '`') {
      const close = raw.indexOf('`', i + 1)
      if (close !== -1) {
        flush(i)
        tokens.push({ type: 'code', text: raw.slice(i + 1, close), start: i, end: close + 1 })
        i = close
        continue
      }
    }

    const isImage = ch === '!' && raw[i + 1] === '['
    if (ch === '[' || isImage) {
      const open = isImage ? i + 1 : i
      const close = findClosing(raw, open + 1, '[', ']')
      if (close !== -1 && raw[close + 1] === '(') {
        const dest = parseDestination(raw, close + 2)
        if (dest) {
          flush(i)
          tokens.push({
            type: isImage ? 'image' : 'link',
            text: raw.slice(open + 1, close),
            dest: dest.dest,
            start: i,
            end: dest.end,
          })
          i = dest.end - 1
          continue
        }
      }
    }

    if (ch === '<') {
      const close = raw.indexOf('>', i + 1)
      if (close !== -1) {
        text += ' '
        i = close
        continue
      }
    }

    text += ch
  }

  flush(raw.length)
  return tokens
}

export interface LeadingFlags {
  text: string
  web: boolean
  starred: boolean
  featured: boolean
  redirect: boolean
}

const FLAG_CHARS = new Set([
  '\uFE0F',
  '\uFE0E',
  '\u200D',
  '\u20E3',
  '\u2060',
  '\u200B',
  '\u21AA',
  '\u21A9',
  '\u27A1',
  '\u2B05',
  '\u2B06',
  '\u2B07',
])

function isEmoji(code: string): boolean {
  return FLAG_CHARS.has(code) || /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(code)
}

/** Remove the leading flags (`🌐`, `⭐`, `🌟`, `↪️`) and any other leading emoji. */
export function takeLeadingFlags(input: string): LeadingFlags {
  let web = false
  let starred = false
  let featured = false
  let redirect = false
  let i = 0

  while (i < input.length) {
    const code = String.fromCodePoint(input.codePointAt(i) ?? 0)
    if (!isEmoji(code)) break
    if (code === '🌐') web = true
    else if (code === '⭐' || code === '🌟') {
      if (code === '🌟') featured = true
      else starred = true
    } else if (code === '↪' || code === '\u21AA' || code === '\u21A9') redirect = true
    i += code.length
  }

  let rest = input.slice(i).replace(/^\s+/, '')
  rest = rest.replace(/^[-–—•·:]+\s*/, '')
  return { text: rest, web, starred, featured, redirect }
}

/** Flatten inline markup to readable text, keeping link labels. */
export function inlineToText(raw: string): string {
  return cleanText(
    parseInline(raw)
      .map((token) => {
        if (token.type === 'link' || token.type === 'image') return token.text
        return token.text
      })
      .join(''),
  )
}

/** Strip the decorative arrows used in FMHY headings. */
export function cleanHeading(raw: string): string {
  let out = inlineToText(raw)
  out = out.replace(/^[►▷◄◁▶▸\s]+/, '').replace(/[►▷◄◁▶▸\s]+$/, '')
  out = out.replace(/\s*\{#[^}]+\}\s*$/, '')
  return out.replace(/\s+/g, ' ').trim()
}
