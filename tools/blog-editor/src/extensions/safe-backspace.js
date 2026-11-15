import { Extension } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'

/* Backspace / Delete guards.

   ProseMirror's default Backspace at the start of a line joins it into
   whatever sits above. Next to our block types that is destructive:
   - above a box, it node-selects the whole box (next press deletes it)
   - below a heading, it merges the line into the title, and further
     presses eat the title itself.
   Here, a non-empty line simply stays put in both cases. Empty lines are
   still removed by the default behaviour, and Backspace at the start of a
   list item still lifts it out of the list first. */

function prevSibling($from) {
  const depth = $from.depth
  if (depth < 1) return null
  const index = $from.index(depth - 1)
  if (index === 0) return null            // first child: default lift/join applies
  return $from.node(depth - 1).child(index - 1)
}

function guardBackspace(editor) {
  const { state } = editor
  const { selection } = state
  if (!(selection instanceof TextSelection)) return false

  if (selection.empty) {
    const { $from } = selection
    if ($from.parentOffset !== 0 || !$from.parent.isTextblock) return false
    if ($from.parent.content.size === 0) return false
    const prev = prevSibling($from)
    if (!prev) return false
    if (prev.type.name === 'box') return true
    if (prev.type.name === 'heading' && $from.parent.type.name !== 'heading') return true
    return false
  }

  return deleteRangeKeepingHeading(editor)
}

/* Deleting a selection that swallows whole blocks (e.g. an entire list)
   can leave the cursor at the end of the heading above, where the next
   Backspace starts deleting the title. Leave an empty line instead. */
function deleteRangeKeepingHeading(editor) {
  const { state, view } = editor
  const { $from } = state.selection
  if ($from.parent.type.name === 'heading') return false
  const tr = state.tr.deleteSelection()
  const $new = tr.selection.$from
  if ($new.parent.type.name !== 'heading') return false
  const after = $new.after($new.depth)
  tr.insert(after, state.schema.nodes.paragraph.create())
  tr.setSelection(TextSelection.create(tr.doc, after + 1))
  view.dispatch(tr.scrollIntoView())
  return true
}

export const SafeBackspace = Extension.create({
  name: 'safeBackspace',
  priority: 1000,

  addKeyboardShortcuts() {
    return {
      Backspace: () => guardBackspace(this.editor),
      Delete: () => {
        const sel = this.editor.state.selection
        if (!(sel instanceof TextSelection) || sel.empty) return false
        return deleteRangeKeepingHeading(this.editor)
      },
    }
  },
})
