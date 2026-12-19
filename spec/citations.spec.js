// SPDX-FileContributor: Christophe Prud'homme
// SPDX-FileCopyrightText: 2026 Christophe Prud'homme
// SPDX-License-Identifier: MIT
/* global describe it */
'use strict'

const assert = require('node:assert/strict')
const path = require('node:path')
const classify = require('@antora/content-classifier')
const convert = require('@antora/document-converter')
const citations = require('../src/citations')
require('@asciidoctor/core')()
const main = require('../src')
const data = [
  { id: 'ghia', title: 'Numerical solutions', type: 'article-journal', DOI: 'https://doi.org/10.1016/0021-9991(82)90058-4' },
  { id: 'erturk', title: 'Steady flow', type: 'article-journal', author: [{ family: 'Gökçöl' }] },
  { id: 'bruneau', title: 'Cavity & flow', type: 'article-journal' },
  { id: 'haferssas', title: 'Time averages', type: 'webpage', URL: 'https://docs.example.org/page' },
]
const source = (p, body) => ({
  path: p, contents: Buffer.from(body), src: { path: p, basename: path.basename(p), extname: path.extname(p) },
})
function fixture (body, rows = data, name = 'toolboxes', version = 'latest') {
  const files = [
    source('modules/cfd/pages/cavity.adoc', '= Cavity\n\n' + body),
    source('modules/cfd/partials/profile.adoc', 'See cite:ghia[Tables I and II].'),
  ]
  if (rows) files.push(source('modules/ROOT/partials/references.csl.json', JSON.stringify(rows)))
  return { name, version, files }
}
function render (...components) {
  const config = { attributes: {}, extensions: [main, citations, citations] }
  const catalog = classify({ site: {} }, components, config)
  return convert(catalog, config).map(page => page.contents.toString())
}
const body = 'See cite:ghia[].\n\nreferences::[]'

describe('Antora bibliography', () => {
  it('resolves all five cavity links and their returns, including an active partial', () => {
    const [html] = render(fixture([
      '== Profiles', '', 'include::partial$profile.adoc[]', '',
      'ifdef::never[]', 'cite:unknown[]', 'endif::[]', '',
      'ifndef::never[]', 'cite:erturk[] cite:bruneau[] cite:haferssas[] cite:ghia[]', 'endif::[]',
      '', '== References', '', 'references::[]',
    ].join('\n')))
    assert.equal(html.match(/class="citation"/g).length, 5)
    assert.equal(html.match(/data-pagefind-ignore/g).length, 5)
    assert.equal(html.match(/<li id="ref-/g).length, 4)
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.equal(html.split(' id="' + id + '"').length, 2)
    assert.ok(html.includes('>[1, Tables I and II]</a>'))
    assert.ok(html.includes('>[1]</a>'))
    assert.ok(html.includes('href="https://doi.org/10.1016/0021-9991%2882%2990058-4"'))
    assert.ok(html.includes('Gökçöl') && html.includes('Cavity &amp; flow'))
    assert.ok(html.includes('href="https://docs.example.org/page"'))
  })
  it('preserves escaped, legacy and literal examples and native references without a snapshot', () => {
    const [html] = render(fixture([
      '[source,asciidoc]', '----', 'cite:missing[]', 'cite:[missing]', '----', '',
      '....', 'cite:literal[]', '....', '', '\\cite:escaped[] cite:[old]', '',
      '[bibliography]', '== Books', '', '* [[[book]]] A book',
    ].join('\n'), null))
    for (const call of ['cite:missing[]', 'cite:[missing]', 'cite:literal[]', 'cite:escaped[]', 'cite:[old]', 'id="book"']) {
      assert.ok(html.includes(call), html)
    }
  })
  it('isolates pages, versions and components and keeps section IDs', () => {
    const first = fixture('[[model]]\n== Model\n\n' + body)
    first.files.push(source('modules/cfd/pages/other.adoc', '= Other\n\ncite:erturk[]\n\nreferences::[]'))
    const pages = render(first,
      fixture(body, [{ ...data[0], title: 'Older' }], 'toolboxes', 'old'),
      fixture(body, [{ ...data[0], title: 'Elsewhere' }], 'other'))
    for (const title of ['Numerical solutions', 'Steady flow', 'Older', 'Elsewhere', 'id="model"']) {
      assert.equal(pages.filter(p => p.includes(title)).length, 1)
    }
    assert.ok(pages.every(p => p.includes('>[1]</a>')))
  })
  it('renders imported fields and locators as text', () => {
    const [html] = render(fixture(body.replace('ghia[]', 'ghia[A & B <img>]'), [{
      ...data[0], title: 'One <img src=x> & Two', author: [{ literal: '<script>bad()</script>' }],
    }]))
    assert.doesNotMatch(html, /<script|<img|&amp;amp;/)
    assert.ok(html.includes('A &amp; B &lt;img&gt;'), html)
  })
  for (const [text, rows, reason] of [
    [body, null, /Missing ROOT/], [body, [], /Unknown reference/],
    [body, data.concat(data[0]), /Duplicate key/],
    ['cite:ghia[]', data, /Expected one/], [body + '\n\nreferences::[]', data, /Expected one/],
    ['[[ref-ghia]]\n== Results\n\n' + body, data, /collision/],
    ...['javascript:bad', 'https://user@host.org', 'https://localhost/a', 'https://example.org/?token=bad'].map(URL =>
      [body, [{ ...data[0], DOI: undefined, URL }], /unsafe link/]),
  ]) {
    it('reports the page, edition and key for ' + reason + ' ' + (rows?.[0]?.URL || text.length), () => {
      assert.throws(() => render(fixture(text, rows)), error => {
        assert.match(error.message, /toolboxes@latest:.*cavity\.adoc: .*ghia/)
        assert.match(error.message, reason)
        return true
      })
    })
  }
})
