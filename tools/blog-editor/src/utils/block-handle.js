import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { LINKABLE_BLOCKS, ensureBlockId, findBlockById, blockLabel } from '../extensions/heading-anchor.js'

/* Block handle: hover any top-level block and a small link button appears
   just outside its top-left corner (as block handles do in Notion). Click
   it to copy a link to that block (#id) for use with Cmd+K. */

const SIZE = 22
const GAP = 6
const LINK_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/></svg>'
const CHECK_ICON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>'

let lastCopiedId = null

/* The id most recently copied with the handle (offered first in Cmd+K). */
export function getLastCopiedId() { return lastCopiedId }

/* Briefly tint a block so it is obvious which one a link points to. */
export function flashBlock(editor, pos) {
  const dom = editor.view.nodeDOM(pos)
  if (!dom || !dom.getBoundingClientRect) return
  const r = dom.getBoundingClientRect()
  const el = document.createElement('div')
  el.className = 'block-flash'
  el.style.left = `${r.left - 6}px`
  el.style.top = `${r.top - 3}px`
  el.style.width = `${r.width + 12}px`
  el.style.height = `${r.height + 6}px`
  document.body.appendChild(el)
  el.addEventListener('animationend', () => el.remove())
}

/* Pasting a copied block link (#id):
   - over selected text, it turns that text into the link;
   - on an empty cursor, it inserts the block's own label as the link. */
function blockLinkPaste(editor) {
  return new Plugin({
    key: new PluginKey('blockLinkPaste'),
    props: {
      handlePaste(view, event) {
        const text = (event.clipboardData?.getData('text/plain') || '').trim()
        if (!/^#[A-Za-z0-9-]+$/.test(text)) return false
        const pos = findBlockById(editor, text.slice(1))
        if (pos === null) return false
        const { state } = view
        if (!(state.selection instanceof TextSelection)) return false
        const mark = state.schema.marks.link.create({ href: text, target: null })
        const { from, to, empty } = state.selection
        let tr = state.tr
        if (empty) {
          const label = blockLabel(state.doc.nodeAt(pos))
          tr = tr.insertText(label, from).addMark(from, from + label.length, mark)
          tr = tr.removeStoredMark(state.schema.marks.link)
        } else {
          tr = tr.addMark(from, to, mark)
        }
        view.dispatch(tr.scrollIntoView())
        return true
      },
    },
  })
}

export function setupBlockHandle(editor) {
  editor.registerPlugin(blockLinkPaste(editor))

  const area = document.querySelector('.editor-main')
  if (!area) return

  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'block-handle'
  btn.title = 'Copy a link to this block'
  btn.setAttribute('aria-label', 'Copy a link to this block')
  btn.innerHTML = LINK_ICON
  document.body.appendChild(btn)

  let currentPos = null
  let copiedTimer = null
  let currentRect = null
  let busy = false   // true while a click is assigning the id (which fires an editor update)

  function hide() {
    if (copiedTimer || busy) return  // keep the tick visible until it times out
    btn.classList.remove('block-handle-visible')
    currentPos = null
    currentRect = null
  }

  // The top-level block level with the pointer, or null
  function blockAt(x, y) {
    const view = editor.view
    const col = view.dom.getBoundingClientRect()
    if (x < col.left - (SIZE + GAP + 14) || x > col.right) return null
    let best = null
    editor.state.doc.forEach((node, offset) => {
      if (!LINKABLE_BLOCKS.includes(node.type.name)) return
      if (node.type.name === 'paragraph' && node.content.size === 0) return   // nothing to link to
      const dom = view.nodeDOM(offset)
      if (!dom || !dom.getBoundingClientRect) return
      const rect = dom.getBoundingClientRect()
      const dist = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0
      if (dist <= 8 && (!best || dist < best.dist)) best = { pos: offset, dom, rect, dist }
    })
    return best
  }

  function place(block) {
    const { dom, rect } = block
    // Centre the button on the block's first line of text
    const lineHeight = parseFloat(getComputedStyle(dom).lineHeight) || SIZE
    const firstLine = Math.min(lineHeight, rect.height)
    const padTop = parseFloat(getComputedStyle(dom).paddingTop) || 0
    const top = dom.matches('p, h1, h2, h3, ul, ol, blockquote')
      ? rect.top + padTop + (firstLine - SIZE) / 2
      : rect.top
    btn.classList.add('block-handle-visible')
    btn.style.top = `${Math.max(top, 0)}px`
    btn.style.left = `${Math.max(2, rect.left - SIZE - GAP)}px`
  }

  function update(x, y) {
    const block = blockAt(x, y)
    if (!block) { hide(); return }
    if (copiedTimer && block.pos !== currentPos) {
      clearTimeout(copiedTimer); copiedTimer = null
      btn.innerHTML = LINK_ICON; btn.classList.remove('block-handle-copied')
    }
    currentPos = block.pos
    currentRect = block.rect
    place(block)
  }

  document.addEventListener('mousemove', e => {
    if (e.target === btn || btn.contains(e.target)) return   // stay put while hovering the button
    if (!area.contains(e.target)) { hide(); return }
    // Still inside the block we are already showing the handle for: nothing to do
    if (currentRect && e.clientY >= currentRect.top && e.clientY <= currentRect.bottom &&
        e.clientX >= currentRect.left - (SIZE + GAP + 14) && e.clientX <= currentRect.right) return
    update(e.clientX, e.clientY)
  })
  window.addEventListener('scroll', () => { if (!copiedTimer) hide() }, { passive: true })
  editor.on('update', () => { if (!copiedTimer) hide() })   // typing: get out of the way

  btn.addEventListener('mousedown', e => e.preventDefault())   // keep the editor's selection
  btn.addEventListener('click', async () => {
    if (currentPos === null) return
    busy = true
    const id = ensureBlockId(editor, currentPos)
    busy = false
    if (!id) return
    lastCopiedId = id
    flashBlock(editor, currentPos)
    try { await navigator.clipboard.writeText(`#${id}`) } catch { /* clipboard blocked */ }
    btn.innerHTML = CHECK_ICON
    btn.classList.add('block-handle-copied')
    btn.title = 'Link copied. Paste it onto selected text, or pick it in Cmd+K'
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      copiedTimer = null
      btn.innerHTML = LINK_ICON
      btn.classList.remove('block-handle-copied')
      btn.title = 'Copy a link to this block'
    }, 1500)
  })
}
