# Blog Editor

Local WYSIWYG blog editor for harrymayne.com.

## Quick Start

```bash
# If menu bar app is installed, just click the "B" icon
# Otherwise, start manually:
cd tools/blog-editor
python3 server.py --port 4400
# Open http://localhost:4400
```

## Architecture

- **Editor**: TipTap (ProseMirror) rich text editor with custom extensions
- **Server**: Python stdlib HTTP server (no dependencies) with REST API
- **Storage**: Drafts saved as JSON in `docs/blog/.drafts/<slug>/draft.json`
- **Menu bar**: rumps-based macOS app at `/usr/local/performance_software/blog_editor/`

## Files

| File | Purpose |
|------|---------|
| `server.py` | HTTP server + REST API for drafts CRUD, image upload, publish |
| `src/editor.js` | Main editor: TipTap setup, toolbar, sidebar, metadata, save/load |
| `src/dashboard.js` | Draft list dashboard |
| `src/extensions/math.js` | Inline ($...$) and display math with live KaTeX |
| `src/extensions/sidenote.js` | Tufte-style sidenotes with expandable editor |
| `src/extensions/figure.js` | Figures with image upload, caption, size toggle |
| `src/extensions/citation.js` | Citation block with BibTeX |
| `src/extensions/box.js` | Nestable coloured-outline boxes with rows/columns |
| `src/extensions/slash-commands.js` | `/` command menu |
| `src/extensions/safe-backspace.js` | Backspace/Delete guards next to boxes and headings |
| `src/extensions/text-color.js` | Coloured text mark (same six colours as boxes) |
| `src/extensions/heading-anchor.js` | Stable ids on headings and other blocks, for internal links |
| `src/utils/block-handle.js` | Hover handle that copies a link to a block; smart paste of block links |
| `src/utils/feedback.js` | Feedback button + popover (dashboard and editor) |
| `FEEDBACK.md` | Feedback notes: Open items to fix in the next upgrade, Done history |
| `src/utils/api.js` | Fetch wrappers for the REST API |
| `src/utils/export-html.js` | TipTap JSON to blog HTML template converter |
| `html/` | Dashboard, editor, preview HTML pages |
| `css/editor.css` | Editor-specific styles |
| `build.js` | esbuild bundler config |

## Rebuilding JS

```bash
cd tools/blog-editor
npm install  # first time only
node build.js
```

## API Endpoints

- `GET /api/drafts` - List all drafts
- `POST /api/drafts` - Create draft (`{"slug": "..."}`)
- `GET /api/drafts/:slug` - Load draft
- `PUT /api/drafts/:slug` - Save draft
- `DELETE /api/drafts/:slug` - Delete draft
- `POST /api/drafts/:slug/upload` - Upload image (multipart)
- `GET /api/drafts/:slug/assets/:file` - Serve draft asset
- `GET /api/drafts/:slug/preview` - Server-rendered preview
- `POST /api/drafts/:slug/publish` - Publish to live blog
- `GET /api/feedback` - Count of open feedback notes
- `POST /api/feedback` - Append a note to `FEEDBACK.md` (`{"text": "...", "slug": "..."}`)

## Design Principles

1. **Simple enough to understand everything, flexible enough to do what I need.** Every control should be self-explanatory. No feature should require guessing.
2. **Match Google Docs conventions where possible.** Cmd+K for links, Cmd+B/I/U for formatting, word count methodology, etc.
3. **Live preview in editor.** TOC updates live as you type headings. Sidenotes appear in the margin in real time. Math renders immediately.
4. **Rich text everywhere text appears.** Captions, sidenotes, and any text field should support bold/italic/links via keyboard shortcuts.
5. **No data loss on tab switch.** Popovers and inputs must persist when the user switches browser tabs and returns.

## Heading Levels

- H1, H2, H3 are available in the editor
- In published blog posts, the post title is the page `<h1>`, so body headings typically start at H2
- H1 is available for flexibility but H2 is the standard section heading

## Figure Sizes

Three sizes cycle through via buttons:
- **Full** (100% width)
- **Med** (75% width, class: `blog-figure-sm`)
- **Sm** (55% width, class: `blog-figure-md`)

## Sidenotes

Sidenotes sit in the right margin, level with their marker (LessWrong style), in the editor, preview and published post, so they never break up the sentence. In the editor this is `layoutSidenotes()` in `src/extensions/sidenote.js`: it positions each callout absolutely, stacks notes that would overlap, and shifts the text column left when the window is too narrow to centre it with a full gutter. Below roughly 1,260px (with the sidebar open) there is no room and notes fall back to inline callout boxes. Published notes are floated `<span class="blog-sidenote">` elements (a span, so a note mid-paragraph does not close the `<p>`); `blog.js` nudges apart any that overlap.

Markers are letters (a, b, c ...), not numbers, so they never read as part of a numbered list. The stored `number` attribute stays numeric and is renumbered in document order by a plugin on every change. Content is stored as HTML for rich text support.

## Links to blocks

Every top-level block (heading, paragraph, list, quote, code block, box, figure, display equation) can be linked to. Blocks carry an optional stable `id` (`src/extensions/heading-anchor.js`), assigned the first time a link is made and kept when the text changes; ids read like the block (a heading's text, or a paragraph's first six words). Ids duplicated by splitting or pasting are cleared on the copy.

- **Handle** (`src/utils/block-handle.js`): hovering a block fades in a small link button just outside its top-left corner, as block handles do in Notion. Clicking copies `#id`, shows a tick, and briefly tints the block. It is a single fixed-position button placed on mousemove, hidden while typing and scrolling. Keep it quiet: no colour, no label, no badge.
- **Paste**: pasting a copied `#id` onto selected text makes that text the link; pasting on an empty cursor inserts the block's own label as the link.
- **Cmd+K**: the popover lists every heading plus any block that already has an id, with the one just copied first.
- **Cmd+click** an internal link in the editor to jump to its block (which is tinted on arrival).
- **Publish/preview**: an H2's id becomes its `<section id>`; every other block gets `id` on its own element.

## Spacing under titles

The gap under a heading is set by the heading alone (13px) and whatever follows drops its own top margin, so the gap is identical before a paragraph, list, box or quote. A list directly after a paragraph is pulled up (`-0.6em`) so it reads as part of the sentence introducing it. The same rules are in `docs/blog/blog.css` so published posts match. Do not give block types their own top margins; add space with the block above.

## Sidebar

The button next to the back arrow (or Cmd+\) hides the left sidebar; the post then centres in the window. The choice is remembered in `localStorage` and applied by an inline script before first paint so the sidebar never slides out on load.

## Coloured text

Toolbar `A` button: six colours (same keys as boxes) plus Default. Stored as a `textColor` mark, rendered as `<span class="blog-text-<color>">`, styled in `docs/blog/blog.css`.

## Backspace rules

`src/extensions/safe-backspace.js`: Backspace at the start of a non-empty line directly below a box or a heading does nothing (the default would select and then delete the box, or merge the line into the title). Empty lines are still removed, and Backspace at the start of a list item still lifts it out of the list. Deleting a selection that swallows whole blocks leaves an empty line rather than dropping the cursor into the heading above.

## Colour

The editor chrome (top bar, sidebar, popovers, dashboard) is black and white only; do not add accent colours or colour emoji to it. Colour belongs to post content: boxes, coloured text, sidenote markers and links. Links are Google DeepMind blue, `#0053d6` (the fill colour of the 2019-2023 DeepMind logo, read from its SVG; the current site's brand blue is the lighter `#3186ff`), set on `.blog-content a` in `blog.css` so published posts match.

## Feedback and upgrades

The Feedback button (dashboard top right, editor top bar) appends a dated note to `FEEDBACK.md` under Open. The button deliberately shows no count or badge (nothing in the chrome should pull attention from the writing). An upgrade means: read the Open items, reproduce and fix them, test in the browser, then move each to Done.

## Top bar

Above 1,500px the toolbar sits on one row. Below that it drops to a second row so no button is hidden behind the title or the action buttons.

## Boxes

Coloured-outline containers (`src/extensions/box.js`): schema is `box > boxRow+ > boxCell+`, cells hold any block content, so boxes nest inside boxes. Insert via the ▦ toolbar button or `/box`. Hovering a box reveals a control bar (innermost box only, via CSS `:has()`): 6 colour swatches (grey/red/blue/green/orange/purple), `+ Col` / `− Col` (horizontal splits), `+ Row` / `− Row` (vertical splits), and `×` to delete. Removing a column/row deletes the trailing cells (undo with Cmd+Z). Shared markup/classes (`blog-box`, `blog-box-row`, `blog-box-cell`, `blog-box-<color>`) are styled in `docs/blog/blog.css`, so editor, preview, and published post all match; editor-only control chrome lives in `css/editor.css`. Rows stack vertically on ≤479px screens. In `export-html.js`, box children are indented so an `<h2>` inside a box never triggers the top-level section splitter.

## Lists

Tight, Notion-style spacing: `li { margin-bottom: 0.1em }` and `li p { margin: 0 }` in both `blog.css` and `editor.css` (Harry likes lists very tight). Don't reintroduce paragraph margins inside list items — TipTap wraps every list item's text in a `<p>`, which is where the old oversized gaps came from.

## Talk to Claude

Topbar button that saves the draft, then POSTs `/api/drafts/:slug/talk-to-claude`. The server (in a background thread) opens the website repo + draft.json in VS Code, then uses System Events keystrokes to open a new integrated terminal and run `warclaude "<context prompt>"` (Harry's alias for `claude --dangerously-skip-permissions`). Claude's collaborator behaviour is defined in the repo-root `CLAUDE.md` under "Blog Collaborator Mode". Requirements: VS Code CLI at the standard app path, the `warclaude` alias in `~/.zshrc`, and Accessibility permission for the process running `server.py` (macOS prompts on first use; failures are logged to the server log with a pointer).

## Testing

**Every change to the editor MUST be visually tested before considering it done.** Reading code is not enough; the editor has complex interactions between CSS, ProseMirror, and multiple loaded stylesheets (Webflow, blog, editor) that create subtle bugs invisible in source code.

After any change:
1. Start the server (`python3 server.py --port 4400`)
2. Open `http://localhost:4400` in a browser and create or open a test draft
3. Test every feature you changed by actually using it as a user would:
   - Type text, press Enter, create headings, switch between heading levels
   - Click every toolbar button and verify it works
   - Check the topbar doesn't shift at any point (type, press Enter, change heading levels)
   - Insert a sidenote, click into it, verify cursor appears, type text, use Cmd+B
   - Insert a figure, click each size button (Full/Med/Sm), verify the image resizes
   - Check nothing is cut off or overflowing at the viewport edges
4. Use screenshots or WebFetch to verify the visual state if you don't have computer use

Common pitfalls:
- The Webflow CSS (`site-2-*.css`) applies global styles to `body`, `figure`, `button`, `*` etc. that can override editor styles. Always use high-specificity selectors.
- `display: inline` elements can't have `min-width`, `min-height`, or show reliable cursors. Use `inline-block` or `block` for interactive elements.
- CSS Grid with fixed column widths is more stable than flexbox for toolbars (flex items shift when content changes width).
- The `normalizeSize()` function maps old data values to new ones; be careful not to accidentally map NEW values through the compat layer.

## Menu Bar App

Install: `/usr/local/performance_software/blog_editor/install.sh`
Uninstall: `launchctl bootout gui/$(id -u)/com.blog_editor.menubar`
