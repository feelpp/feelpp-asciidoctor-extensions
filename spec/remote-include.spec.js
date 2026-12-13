/* global describe it */
const assert = require('node:assert/strict')
const childProcess = require('node:child_process')
const asciidoctor = require('@asciidoctor/core')()
const extension = require('../src/remote-include-processor')

const manual = [
  ':feelpp: Feel++', '= feelpp_demo(1)',
  'Alice <https://github.com/alice[@alice]>; Bob',
  ':manmanual: feelpp_demo', ':man-linkstyle: pass:[blue R < >]', 'v1.2.3-rc.1: ',
  '', '== NAME', '', '{manmanual} - demo', '', '== SYNOPSIS', '', '----', '{manmanual} --help', '----',
].join('\n')

function render (source, { prefix = '= User Guide\n\n', suffix = '', attrs = '', antora = true } = {}) {
  const registry = asciidoctor.Extensions.create()
  extension.register(registry)
  const input = prefix + 'include::https://example.org/demo.adoc[' + attrs + ']\n\n' + suffix
  const original = childProcess.execFileSync
  try {
    childProcess.execFileSync = () => source
    return asciidoctor.convert(input, {
      safe: 'safe', extension_registry: registry, attributes: antora ? { 'site-gen-antora': '' } : {},
    })
  } finally {
    childProcess.execFileSync = original
  }
}

describe('Embedded Feel++ manual pages', () => {
  it('renders authors and keeps command sections addressable without leaking the manual header', () => {
    const html = render(manual, { attrs: 'leveloffset=+1' })
    assert.match(html, /<h2 id="_feelpp_demo1">feelpp_demo\(1\)<\/h2>/)
    assert.match(html, /<h3 id="_synopsis">SYNOPSIS<\/h3>/)
    assert.match(html, /manpage-authors/)
    assert.match(html, /Alice <a href="https:\/\/github.com\/alice">@alice<\/a>/)
    assert.match(html, /<p>Bob<\/p>/)
    assert.match(html, /feelpp_demo - demo/)
    assert.match(html, /<pre>feelpp_demo --help<\/pre>/)
    assert.doesNotMatch(html, /:manmanual:|:man-linkstyle:|blue R|v1\.2\.3|\{manmanual\}/)
  })

  it('handles a manual without a revision and preserves the surrounding document attributes', () => {
    const input = manual.replace('v1.2.3-rc.1: \n', '').replace(/\n/g, '\r\n')
    const html = render(input, { prefix: '= Title\n:manmanual: outer\n\n', suffix: 'After {manmanual}' })
    assert.match(html, /<h2 id="_feelpp_demo1">/)
    assert.match(html, /feelpp_demo - demo/)
    assert.match(html, /After outer/)
  })

  it('leaves whole documents, selected lines, ordinary includes and non-Antora conversions alone', () => {
    assert.doesNotMatch(render(manual, { prefix: '' }), /manpage-authors/)
    assert.doesNotMatch(render(manual, { attrs: 'lines=3' }), /manpage-authors/)
    assert.match(render('A literal :manmanual: example.'), /A literal :manmanual: example/)
    assert.doesNotMatch(render(manual, { antora: false, attrs: 'leveloffset=+1' }), /manpage-authors/)
    assert.doesNotMatch(render(manual.replace(':manmanual: feelpp_demo', ':manmanual: other'), { attrs: 'leveloffset=+1' }), /manpage-authors/)
  })
})
