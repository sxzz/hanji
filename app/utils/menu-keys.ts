/** Arrow, Home and End keys move focus between a menu's items. */
export function moveMenuFocus(
  event: KeyboardEvent,
  menu: HTMLElement | null | undefined,
): void {
  const items = [
    ...(menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []),
  ]
  const current = Math.max(
    0,
    items.indexOf(document.activeElement as HTMLElement),
  )
  const next: Record<string, number> = {
    ArrowDown: current + 1,
    ArrowUp: current - 1,
    Home: 0,
    End: -1,
  }
  if (!items.length || !(event.key in next)) return
  event.preventDefault()
  items.at(next[event.key]! % items.length)?.focus()
}
