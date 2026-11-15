import { Node, mergeAttributes } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'

/* Sidenote markers are letters (a, b, ... z, aa, ab ...) so they never
   read as a second set of numbers next to an ordered list. The stored
   attribute stays numeric. */
export function sidenoteLabel(n) {
  let num = Math.max(1, parseInt(n, 10) || 1)
  let out = ''
  while (num > 0) {
    num -= 1
    out = String.fromCharCode(97 + (num % 26)) + out
    num = Math.floor(num / 26)
  }
  return out
}

/* ------------------------------------------------------------------ */
/*  Margin layout                                                      */
/*  When the window is wide enough, sidenotes sit in a gutter to the   */
/*  right of the text column (level with their marker) instead of      */
/*  breaking up the paragraph. Narrow windows fall back to inline.     */
/* ------------------------------------------------------------------ */

const NOTE_WIDTH = 240
const NOTE_GAP = 32
const GUTTER = NOTE_WIDTH + NOTE_GAP + 24   // right padding reserved for notes
const COLUMN = 680
const LEFT_PAD = 24
let layoutQueued = false

export function scheduleSidenoteLayout() {
  if (layoutQueued) return
  layoutQueued = true
  requestAnimationFrame(() => { layoutQueued = false; layoutSidenotes() })
}

export function layoutSidenotes() {
  const main = document.querySelector('.editor-main')
  const column = document.getElementById('editor-content')
  if (!main || !column) return
  const callouts = [...column.querySelectorAll('.sidenote-callout')]

  // Room available for column + gutters inside the main area
  const avail = main.clientWidth - LEFT_PAD
  const marginMode = avail >= COLUMN + GUTTER
  document.body.classList.toggle('sidenotes-margin', marginMode)

  if (!marginMode) {
    main.style.paddingRight = ''
    callouts.forEach(c => { c.style.left = ''; c.style.top = '' })
    return
  }

  // Keep the column centred when there is plenty of room; otherwise push it
  // left just far enough to leave a full gutter on the right.
  const pad = Math.min(GUTTER, Math.max(LEFT_PAD, COLUMN + 2 * GUTTER - avail))
  main.style.paddingRight = `${pad}px`

  const colRight = column.getBoundingClientRect().right
  let prevBottom = -Infinity
  callouts.forEach(callout => {
    const ref = callout.parentElement.querySelector('.sidenote-ref')
    const parent = callout.offsetParent || document.body
    const pRect = parent.getBoundingClientRect()
    const refTop = ref ? ref.getBoundingClientRect().top : pRect.top
    const top = Math.max(refTop - 2, prevBottom + 10)   // never overlap the note above
    callout.style.left = `${colRight + NOTE_GAP - pRect.left - parent.clientLeft}px`
    callout.style.top = `${top - pRect.top - parent.clientTop}px`
    prevBottom = top + callout.offsetHeight
  })
}

export const Sidenote = Node.create({
  name: 'sidenote',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      number: { default: 1 },
      content: { default: '' }, // stores HTML for rich text
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-sidenote]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, {
      'data-sidenote': '',
      'data-number': node.attrs.number,
      class: 'sidenote-node',
    }), `[${sidenoteLabel(node.attrs.number)}]`]
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('sidenoteRenumber'),
        // Keep sidenotes numbered in document order (a, b, c down the page),
        // whatever order they were written in.
        appendTransaction: (trs, _old, state) => {
          if (!trs.some(t => t.docChanged)) return null
          let tr = null
          let i = 0
          state.doc.descendants((node, pos) => {
            if (node.type.name !== 'sidenote') return
            i += 1
            if (node.attrs.number !== i) {
              tr = tr || state.tr
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, number: i })
            }
          })
          return tr
        },
      }),
    ]
  },

  addNodeView() {
    return ({ node, getPos, editor }) => {
      const dom = document.createElement('span')
      dom.classList.add('sidenote-node')

      // Superscript ref number (inline in text)
      const ref = document.createElement('sup')
      ref.classList.add('sidenote-ref')
      ref.textContent = sidenoteLabel(node.attrs.number)
      dom.appendChild(ref)

      // Inline callout box (always visible below the ref)
      const callout = document.createElement('div')
      callout.classList.add('sidenote-callout')

      const numLabel = document.createElement('span')
      numLabel.classList.add('sidenote-callout-num')
      numLabel.textContent = sidenoteLabel(node.attrs.number)
      callout.appendChild(numLabel)

      // Rich text content area — use a div for proper cursor/selection
      const contentEl = document.createElement('div')
      contentEl.classList.add('sidenote-callout-content')
      contentEl.contentEditable = 'true'
      contentEl.innerHTML = node.attrs.content || ''
      callout.appendChild(contentEl)
      dom.appendChild(callout)

      let currentNode = node

      const commit = () => {
        const html = contentEl.innerHTML
        // Don't commit if it's just <br> (empty div artifact)
        const cleanHTML = html === '<br>' ? '' : html
        const pos = getPos()
        if (typeof pos === 'number' && cleanHTML !== currentNode.attrs.content) {
          editor.view.dispatch(
            editor.view.state.tr.setNodeMarkup(pos, undefined, {
              ...currentNode.attrs,
              content: cleanHTML,
            })
          )
        }
      }

      // Click on ref number focuses the content area
      ref.addEventListener('click', e => {
        e.stopPropagation()
        e.preventDefault()
        contentEl.focus()
      })

      // Save content on input
      contentEl.addEventListener('input', () => { commit(); scheduleSidenoteLayout() })

      // Blur = commit
      contentEl.addEventListener('blur', () => commit())

      // Support keyboard shortcuts inside the contenteditable
      contentEl.addEventListener('keydown', e => {
        e.stopPropagation()
        if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
          e.preventDefault()
          document.execCommand('bold')
        }
        if ((e.metaKey || e.ctrlKey) && e.key === 'i') {
          e.preventDefault()
          document.execCommand('italic')
        }
        if ((e.metaKey || e.ctrlKey) && e.key === 'u') {
          e.preventDefault()
          document.execCommand('underline')
        }
        // Escape to return to main editor
        if (e.key === 'Escape') {
          e.preventDefault()
          commit()
          editor.commands.focus()
        }
      })

      // Prevent ProseMirror from interfering with the contentEditable.
      // We stop propagation on mousedown so ProseMirror's root handler
      // never sees clicks inside the callout, and the browser's native
      // contentEditable behavior (cursor placement, text selection) works.
      callout.addEventListener('mousedown', e => {
        e.stopPropagation()
      })

      scheduleSidenoteLayout()

      return {
        dom,
        destroy() { scheduleSidenoteLayout() },
        update(updatedNode) {
          if (updatedNode.type.name !== 'sidenote') return false
          currentNode = updatedNode
          ref.textContent = sidenoteLabel(updatedNode.attrs.number)
          numLabel.textContent = sidenoteLabel(updatedNode.attrs.number)
          if (document.activeElement !== contentEl) {
            contentEl.innerHTML = updatedNode.attrs.content || ''
          }
          return true
        },
        selectNode() {
          dom.classList.add('sidenote-selected')
        },
        deselectNode() {
          dom.classList.remove('sidenote-selected')
          commit()
        },
        stopEvent(event) {
          // Let the callout handle ALL its own events (mouse, keyboard, etc.)
          return callout.contains(event.target) || ref.contains(event.target)
        },
        ignoreMutation() { return true },
      }
    }
  },
})
