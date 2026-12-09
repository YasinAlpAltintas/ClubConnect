import { cn } from './ui'

/** Colours for the initials avatar until clubs have their own colour (INC-71) or logo (INC-73). */
const AVATAR_COLOURS = [
  'bg-aurora-primary',
  'bg-aurora-event',
  'bg-aurora-task',
  'bg-aurora-people',
  'bg-aurora-success',
  'bg-aurora-warning-strong',
] as const

/** Up to two initials from the club name, e.g. "Leuven Robotics Lab" → "LR". */
export function clubInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]
  return letters.toUpperCase()
}

/** The same club always gets the same colour. */
export function clubAvatarColour(clubId: string): string {
  let hash = 0
  for (const char of clubId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return AVATAR_COLOURS[hash % AVATAR_COLOURS.length]
}

export interface ClubAvatarProps {
  clubId: string
  name: string
  className?: string
}

/** Club avatar (INC-69): the club's initials on its colour. */
export default function ClubAvatar({ clubId, name, className }: ClubAvatarProps) {
  return (
    <span
      aria-hidden="true"
      data-testid={`club-avatar-${clubId}`}
      className={cn(
        'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-base font-bold text-aurora-on-accent',
        clubAvatarColour(clubId),
        className,
      )}
    >
      {clubInitials(name)}
    </span>
  )
}
