:feelpp: Feel++
# Asciidoctor Extensions by {feelpp}

A set of Asciidoctor extensions used by https://github.com/feelpp/feelpp[> {feelpp}].
There are not tied to {feelpp} and could be useful to other software.

== Offline Antora citations

Use Node.js 22.12 or later. Add this entry once under `asciidoc.extensions`
in each playbook, alongside any existing extensions. Loading the package
root alone leaves citation handling disabled.

[source,yaml]
----
asciidoc:
  extensions:
    - '@feelpp/asciidoctor-extensions/src/citations'
----

Commit a UTF-8 CSL JSON array to `modules/ROOT/partials/references.csl.json`
in the component. Each edition resolves its own Antora partial. Keep any
editorial key registry outside `modules`. No Zotero credentials, network
access or browser scripts are needed to render citations.

[source,json]
----
[
  {"id":"guide","type":"book","title":"A guide to finite elements","issued":{"date-parts":[[2025]]}}
]
----

[source,asciidoc]
----
Compare the two formulations cite:guide[Chapter 2].
Check the mesh assumptions cite:guide[].

== References

references::[]
----

Use ASCII letters followed by letters, digits, dots, underscores or hyphens
for IDs. Cite in body text, including active partials. Quote a locator
containing a comma. Keep one list on each citing page. Reserve `ref-KEY`
and `cite-KEY-N` anchors. Unknown keys, collisions, duplicate IDs and
missing or repeated lists fail the build. Code blocks and native AsciiDoc
bibliographies keep their existing meaning. Only HTML output is covered.

The ordered list follows first use. A return link leads to each occurrence.
Use a DOI, a public HTTPS URL without user information, query or fragment,
or plain metadata. DOI links take precedence. Review source metadata before
publication. Pagefind indexes the entries and skips return links.

Citation.js core and CSL plugin 0.9.0 (MIT) format the text using citeproc
2.5.0 (CPAL-1.0 OR AGPL-1.0 in the npm manifest). The plugin includes
the NLM/Vancouver style by Michael Berkowitz, Andrew Dunning and contributors and the en-US
locale by Andrew Dunning and contributors, both distributed under
https://creativecommons.org/licenses/by-sa/3.0/[CC BY-SA 3.0].

== Executable Python blocks

Python source blocks with the `dynamic` option are executed only when the document declares `:dynamic-blocks:`. Blocks on one page share one IPython session and run in document order.

The execution contract can be configured with document attributes:

[cols="2,2,3",options="header"]
|===
|Attribute |Default |Meaning
|`dynamic-python-interpreter` |`python3` |Interpreter executable used without a shell
|`dynamic-blocks-strict` |false |Fail the document when any dynamic block fails
|`dynamic-blocks-timeout-seconds` |60 |Maximum duration for all dynamic blocks on one page; maximum 600
|`dynamic-blocks-max-output-bytes` |5242880 |Aggregate captured stdout and stderr limit; maximum 104857600
|`dynamic-python-isolate-user-site` |false |Use an isolated home and disable Python user-site packages
|===

Required blocks can also declare `fail-on-error` individually. Matplotlib blocks require a non-empty `figure-alt` attribute.

The child process receives an allowlisted environment. Arbitrary tokens and credentials are not inherited. Temporary paths are redirected to a workspace that is removed after success or failure. When `dynamic-python-isolate-user-site` is enabled, the home, cache, IPython, and Matplotlib paths are isolated as well, and imports cannot fall back to packages from the user's home directory. Enable it in locked virtual environments; the compatibility default retains user package and cache discovery for existing installations.

[IMPORTANT]
====
This feature executes trusted documentation code; it is not an operating-system sandbox. Run it in a job with read-only repository permissions, no publishing credentials, no private content checkout, and appropriate container or runner isolation.
====

== Releases

Releases are published from GitHub Actions using npm trusted publishing (OIDC); no npm access token is stored in the repository.

Before the first release, configure a trusted publisher for `@feelpp/asciidoctor-extensions` on npm with:

* Organization or user: `feelpp`
* Repository: `feelpp-asciidoctor-extensions`
* Workflow filename: `release.yml`
* Environment name: `npm`
* Allowed action: `npm publish`

The release workflow runs on tags named `v*`, tests the package, installs npm 11.5.1 for OIDC trusted publishing, publishes prereleases under the npm `next` dist-tag and stable versions under `latest`, then creates the matching GitHub Release.

To publish a prerelease:

[source,bash]
----
npm version prerelease --preid=rc
git push origin main --follow-tags
----

To publish a stable release:

[source,bash]
----
npm version 1.0.0
git push origin main --follow-tags
----

Confirm the publication with:

[source,bash]
----
npm view @feelpp/asciidoctor-extensions dist-tags
----
