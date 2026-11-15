/* Feedback button: jot down a note about the editor at any time. Notes
   are appended to tools/blog-editor/FEEDBACK.md and worked through in
   the next upgrade. */

export function setupFeedback(button, getContext = () => ({})) {
  if (!button) return
  const label = button.textContent

  const pop = document.createElement('div')
  pop.className = 'feedback-popover'
  pop.style.display = 'none'
  pop.innerHTML = `
    <div class="feedback-title">Feedback on the editor</div>
    <textarea class="feedback-text" rows="4" placeholder="What should change? Bugs, ideas, annoyances..."></textarea>
    <div class="feedback-row">
      <span class="feedback-hint">Cmd+Enter to send</span>
      <button type="button" class="btn btn-sm feedback-cancel">Cancel</button>
      <button type="button" class="btn btn-sm btn-accent feedback-send">Send</button>
    </div>`
  document.body.appendChild(pop)
  const text = pop.querySelector('.feedback-text')
  const hint = pop.querySelector('.feedback-hint')
  const defaultHint = hint.textContent

  async function refreshCount() {
    try {
      const res = await fetch('/api/feedback')
      if (!res.ok) return
      const { open } = await res.json()
      button.textContent = open > 0 ? `${label} (${open})` : label
      button.title = open > 0 ? `${open} open feedback note${open === 1 ? '' : 's'}` : 'Leave feedback on the editor'
    } catch { /* server unreachable: leave the label alone */ }
  }

  function show() {
    const r = button.getBoundingClientRect()
    pop.style.display = 'block'
    pop.style.top = `${r.bottom + 8}px`
    pop.style.left = `${Math.max(8, Math.min(r.right - 340, window.innerWidth - 348))}px`
    hint.textContent = defaultHint
    text.focus()
  }
  function hide() { pop.style.display = 'none' }

  async function send() {
    const value = text.value.trim()
    if (!value) { text.focus(); return }
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: value, ...getContext() }),
      })
      if (!res.ok) throw new Error(await res.text())
      text.value = ''
      hide()
      refreshCount()
    } catch (err) {
      console.error('Feedback failed:', err)
      hint.textContent = 'Could not save, is the server running?'
    }
  }

  button.addEventListener('click', () => (pop.style.display === 'none' ? show() : hide()))
  pop.querySelector('.feedback-cancel').addEventListener('click', hide)
  pop.querySelector('.feedback-send').addEventListener('click', send)
  text.addEventListener('keydown', e => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); hide() }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() }
  })
  document.addEventListener('mousedown', e => {
    if (pop.style.display !== 'none' && !pop.contains(e.target) && e.target !== button) hide()
  })

  refreshCount()
}
