import Heading from '@tiptap/extension-heading'
import { Plugin, PluginKey } from '@tiptap/pm/state'

/* Headings carry an optional stable `id` so other parts of the post can
   link to them (href="#id"). The id is only assigned when a link to the
   heading is first made, and then survives renaming the heading. */

export function slugify(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

export const AnchorHeading = Heading.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      id: {
        default: null,
        parseHTML: el => el.getAttribute('id'),
        renderHTML: attrs => (attrs.id ? { id: attrs.id } : {}),
      },
    }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('headingAnchorDedupe'),
        // Splitting or copy-pasting a heading duplicates its id; the first
        // occurrence keeps it, later ones are cleared.
        appendTransaction: (trs, _old, state) => {
          if (!trs.some(t => t.docChanged)) return null
          const seen = new Set()
          let tr = null
          state.doc.descendants((node, pos) => {
            if (node.type.name !== 'heading' || !node.attrs.id) return
            if (seen.has(node.attrs.id)) {
              tr = tr || state.tr
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, id: null })
            } else {
              seen.add(node.attrs.id)
            }
          })
          return tr
        },
      }),
    ]
  },
})

/* Return the heading's id, assigning a unique one first if it has none. */
export function ensureHeadingId(editor, pos) {
  const node = editor.state.doc.nodeAt(pos)
  if (!node || node.type.name !== 'heading') return null
  if (node.attrs.id) return node.attrs.id
  const taken = new Set()
  editor.state.doc.descendants(n => { if (n.type.name === 'heading' && n.attrs.id) taken.add(n.attrs.id) })
  const base = slugify(node.textContent) || 'section'
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, id }))
  return id
}
