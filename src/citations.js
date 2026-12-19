// SPDX-FileContributor: Christophe Prud'homme
// SPDX-FileCopyrightText: 2026 Christophe Prud'homme
// SPDX-License-Identifier: MIT
'use strict'

const { plugins } = require('@citation-js/core')
require('@citation-js/plugin-csl')

const registered = new WeakSet()
const catalogs = new WeakMap()
const keyPattern = /^[A-Za-z][A-Za-z0-9._-]*$/
const slot = '<!--feelpp-csl-bibliography-->'
const escape = text => String(text).replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])

function records (partial, fail) {
  if (catalogs.has(partial)) return catalogs.get(partial)
  const items = new Map()
  let rows
  try {
    rows = JSON.parse(partial.contents.toString())
  } catch {
    fail('Invalid references.csl.json')
  }
  if (!Array.isArray(rows)) fail('Expected a CSL JSON array')
  for (const item of rows) {
    if (typeof item?.id !== 'string' || !keyPattern.test(item.id)) fail('Invalid editorial key')
    if (items.has(item.id)) fail('Duplicate key ' + item.id)
    items.set(item.id, item)
  }
  catalogs.set(partial, items)
  return items
}

function sourceLink ({ DOI, URL: source }) {
  if (DOI) {
    const doi = decodeURIComponent(DOI.trim().replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, '')).toLowerCase()
    const parts = doi.split('/')
    if (!/^10\.\d{4,9}\/[^\s<>?#\\]+$/.test(doi) || /token=|password=|api[-_]?key=/.test(doi) ||
      parts.some(p => p === '.' || p === '..')) throw Error()
    const target = parts.map(encodeURIComponent).join('/').replaceAll('(', '%28').replaceAll(')', '%29')
    return ' <a href="https://doi.org/' + escape(target) + '">doi:' + escape(doi) + '</a>'
  }
  if (!source) return ''
  const url = new URL(source)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.port ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname) || /\.(localhost|local|internal|test)$/.test(url.hostname) ||
    /[\s\\<>]/.test(source) || /(?:\/Users\/|\/home\/|token=|password=|api[-_]?key=)/i.test(decodeURIComponent(url.pathname))) throw Error()
  return ' <a href="' + escape(url.href) + '">Source</a>'
}

function notice (item, fail) {
  try {
    if (typeof item.title !== 'string' || !item.title || typeof item.type !== 'string') throw Error()
    // Pass structured data directly to the formatter. Keep user IDs out of
    // citeproc's internal object keys and construct links separately.
    const data = { id: 'record' }
    for (const field of ['title', 'type', 'author', 'editor', 'issued', 'container-title', 'publisher',
      'publisher-place', 'volume', 'issue', 'page', 'edition', 'ISBN', 'ISSN']) {
      if (Object.hasOwn(item, field)) data[field] = structuredClone(item[field])
    }
    const text = plugins.output.format('bibliography', [data], {
      format: 'text', template: 'vancouver', lang: 'en-US',
    })
    return escape(text.replace(/^\s*1\.\s*/, '').trim()) + sourceLink(item)
  } catch {
    fail('Invalid metadata or unsafe link for ' + item.id)
  }
}

// Register explicitly in asciidoc.extensions. Antora creates a registry per page.
module.exports.register = function register (registry, { file, contentCatalog }) {
  if (registered.has(registry)) return
  registered.add(registry)
  const { component, version, path } = file.src
  const used = new Map()
  function fail (message) {
    throw Error(component + '@' + (version || 'unversioned') + ':' + path + ': ' + message)
  }

  registry.inlineMacro('cite', function () {
    this.positionalAttributes(['locator'])
    this.process(function (parent, key, attrs) {
      if (!keyPattern.test(key)) fail('Invalid citation key')
      if (!used.has(key)) {
        const partial = contentCatalog.getById({
          component, version, module: 'ROOT', family: 'partial', relative: 'references.csl.json',
        })
        if (!partial) fail('Missing ROOT:partial$references.csl.json for ' + key)
        const item = records(partial, fail).get(key)
        if (!item) fail('Unknown reference ' + key)
        used.set(key, { item, number: used.size + 1, count: 0 })
      }
      const entry = used.get(key)
      const id = 'cite-' + key + '-' + ++entry.count
      const locator = attrs.locator ? ', ' + escape(attrs.locator).replace(/&amp;(amp|lt|gt|quot|#39);/g, '&$1;') : ''
      const link = '<a class="citation" id="' + id + '" href="#ref-' + key + '">[' + entry.number + locator + ']</a>'
      return this.createInline(parent, 'quoted', link, { type: 'unquoted' })
    })
  })

  registry.blockMacro('references', function () {
    this.process(function (parent) {
      return this.createBlock(parent, 'pass', slot)
    })
  })

  registry.postprocessor(function () {
    this.process(function (doc, html) {
      if (!used.size) return html.replaceAll(slot, '')
      if (html.split(slot).length !== 2) fail('Expected one references::[] for ' + [...used.keys()].join(', '))
      const ids = new Map()
      for (const [, id] of html.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)) ids.set(id, (ids.get(id) || 0) + 1)
      const rows = Array.from(used, ([key, { item, number, count }]) => {
        if (ids.has('ref-' + key)) fail('Anchor collision for ref-' + key)
        const back = Array.from({ length: count }, (_, index) => {
          const id = 'cite-' + key + '-' + (index + 1)
          if (ids.get(id) !== 1) fail('Missing or duplicate anchor ' + id)
          return '<a data-pagefind-ignore href="#' + id + '" aria-label="Return to citation ' +
            number + ', occurrence ' + (index + 1) + '">↩ ' + (index + 1) + '</a>'
        })
        return '<li id="ref-' + key + '"><p>' + notice(item, fail) + ' ' + back.join(' ') + '</p></li>'
      })
      return html.replace(slot, () => '<ol class="references">' + rows.join('\n') + '</ol>')
    })
  })
}
