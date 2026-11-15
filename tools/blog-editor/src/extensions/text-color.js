import { Mark } from '@tiptap/core'

/* Coloured text. Same six colour keys as boxes; styled by the shared
   .blog-text-<color> classes in docs/blog/blog.css so the editor,
   preview and published post all match. */

export const TEXT_COLORS = ['red', 'blue', 'green', 'orange', 'purple', 'grey']

export const TextColor = Mark.create({
  name: 'textColor',

  addAttributes() {
    return {
      color: {
        default: 'red',
        parseHTML: el => el.getAttribute('data-text-color'),
        renderHTML: attrs => ({
          'data-text-color': attrs.color,
          class: `blog-text-${TEXT_COLORS.includes(attrs.color) ? attrs.color : 'grey'}`,
        }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-text-color]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0]
  },

  addCommands() {
    return {
      setTextColor: color => ({ commands }) => commands.setMark(this.name, { color }),
      unsetTextColor: () => ({ commands }) => commands.unsetMark(this.name),
    }
  },
})
