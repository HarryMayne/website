import { Extension } from '@tiptap/core'
import Heading from '@tiptap/extension-heading'
import { Plugin, PluginKey } from '@tiptap/pm/state'

/* Linkable blocks.

   Headings and the other block types below carry an optional stable `id`
   so other parts of the post can link to them (href="#id"). The id is only
   assigned when a link to the block is first copied or made, and then
   survives edits to the block's text. */

export const LINKABLE_BLOCKS = [
  'heading', 'paragraph', 'bulletList', 'orderedList', 'blockquote',
  'codeBlock', 'box', 'figure', 'mathDisplay',
]

const idAttribute = {
  default: null,
  parseHTML: el => el.getAttribute('id'),
  renderHTML: attrs => (attrs.id ? { id: attrs.id } : {}),
}

export function slugify(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

export const AnchorHeading = Heading.extend({
  addAttributes() {
    return { ...this.parent?.(), id: idAttribute }
  },
})

export const BlockAnchors = Extension.create({
  name: 'blockAnchors',

  addGlobalAttributes() {
    return [{
      types: LINKABLE_BLOCKS.filter(t => t !== 'heading'),
      attributes: { id: idAttribute },
    }]
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('blockAnchorDedupe'),
        // Splitting or copy-pasting a block duplicates its id; the first
        // occurrence keeps it, later ones are cleared.
        appendTransaction: (trs, _old, state) => {
          if (!trs.some(t => t.docChanged)) return null
          const seen = new Set()
          let tr = null
          state.doc.descendants((node, pos) => {
            const id = node.attrs.id
            if (!id || !LINKABLE_BLOCKS.includes(node.type.name)) return
            if (seen.has(id)) {
              tr = tr || state.tr
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: null })
            } else {
              seen.add(id)
            }
          })
          return tr
        },
      }),
    ]
  },
})

/* Return the block's id, assigning a unique one first if it has none.
   Ids read like the block: the first few words of its text. */
export function ensureBlockId(editor, pos) {
  const node = editor.state.doc.nodeAt(pos)
  if (!node || !LINKABLE_BLOCKS.includes(node.type.name)) return null
  if (node.attrs.id) return node.attrs.id
  const taken = new Set()
  editor.state.doc.descendants(n => { if (n.attrs.id) taken.add(n.attrs.id) })
  const words = node.textContent.trim().split(/\s+/)
  const text = node.type.name === 'heading' ? node.textContent : words.slice(0, 6).join(' ')
  const base = slugify(text) || node.type.name.toLowerCase()
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, id }))
  return id
}

export const ensureHeadingId = ensureBlockId

const TYPE_LABELS = { figure: 'Figure', box: 'Box', mathDisplay: 'Equation', codeBlock: 'Code block' }

/* A short human label for a block: a heading's text, or the first few
   words of anything else. */
export function blockLabel(node) {
  const text = node.textContent.trim().replace(/\s+/g, ' ')
  if (node.type.name === 'heading') return text || 'Untitled section'
  if (!text) return TYPE_LABELS[node.type.name] || 'Block'
  const words = text.split(' ')
  return words.length > 8 ? words.slice(0, 8).join(' ') + '\u2026' : text
}

/* Position of the block with this id, or null. */
export function findBlockById(editor, id) {
  let found = null
  editor.state.doc.descendants((node, pos) => {
    if (found === null && node.attrs.id === id && LINKABLE_BLOCKS.includes(node.type.name)) found = pos
    return found === null
  })
  return found
}
