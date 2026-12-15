import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// The type-system-v2 size tokens (app/globals.css). tailwind-merge only
// knows Tailwind's built-in sizes; an unknown `text-*` class is read as
// a colour, so `text-body text-muted-foreground` would lose one of the
// two. Listing them here puts them in the font-size group.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "display",
            "title-lg",
            "title",
            "heading",
            "body",
            "callout",
            "caption",
            "label",
          ],
        },
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
