import { cn } from './ui'
import { type ClubColour } from '../lib/api'

/** Colours for the initials avatar until clubs have their own colour (INC-71) or logo (INC-73). */
const AVATAR_COLOURS = ['bg-club-1', 'bg-club-2', 'bg-club-3', 'bg-club-4', 'bg-club-5', 'bg-club-6'] as const

/** Up to two initials from the club name, e.g. "Leuven Robotics Lab" → "LR". */
export function clubInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]
  return letters.toUpperCase()
}

/** The avatar background of a chosen club colour (INC-71). */
const CHOSEN: Record<ClubColour, string> = {
  indigo: 'bg-club-1',
  sky: 'bg-club-2',
  orange: 'bg-club-3',
  teal: 'bg-club-4',
  green: 'bg-club-5',
  pink: 'bg-club-6',
}

export function clubAvatarClass(colour: ClubColour): string {
  return CHOSEN[colour]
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
  /** `sm`: the club card in the sidebar (redesign). */
  size?: 'sm' | 'md'
  /** INC-71: the colour the admins chose; without it the club gets a colour from its id. */
  colour?: ClubColour | null
  className?: string
}

/** Club avatar (INC-69): the club's initials on its colour. */
export default function ClubAvatar({ clubId, name, size = 'md', colour, className }: ClubAvatarProps) {
  return (
    <span
      aria-hidden="true"
      data-testid={`club-avatar-${clubId}`}
      className={cn(
        'flex shrink-0 items-center justify-center font-bold text-club-on',
        size === 'sm' ? 'h-9 w-9 rounded-lg text-xs' : 'h-12 w-12 rounded-xl text-base',
        colour ? clubAvatarClass(colour) : clubAvatarColour(clubId),
        className,
      )}
    >
      {clubInitials(name)}
    </span>
  )
}
