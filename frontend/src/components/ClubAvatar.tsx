import { cn } from './ui'
import { type ClubColour } from '../lib/api'
import { useClubLogo } from '../lib/clubLogo'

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
  /** `sm`: the club card in the sidebar (redesign); `lg`: the club page (INC-73). */
  size?: 'sm' | 'md' | 'lg'
  /** Defaults to `club-avatar-<clubId>`. */
  testId?: string
  /** INC-71: the colour the admins chose; without it the club gets a colour from its id. */
  colour?: ClubColour | null
  /** INC-73: the club's logo replaces the colour; needs the token to load it. */
  logoVersion?: string | null
  token?: string
  className?: string
}

/** Club avatar (INC-69): the club's initials on its colour. */
export default function ClubAvatar({ clubId, name, size = 'md', colour, logoVersion, token, testId, className }: ClubAvatarProps) {
  const logo = useClubLogo(clubId, logoVersion, token)
  const shape = size === 'sm' ? 'h-9 w-9 rounded-lg' : size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-12 w-12 rounded-xl'
  const id = testId ?? `club-avatar-${clubId}`
  if (logo) {
    return (
      <img
        src={logo}
        alt=""
        data-testid={id}
        data-logo="true"
        className={cn('shrink-0 object-cover ring-1 ring-aurora-border', shape, className)}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      data-testid={id}
      className={cn(
        'flex shrink-0 items-center justify-center font-bold text-club-on',
        shape,
        size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-lg' : 'text-base',
        colour ? clubAvatarClass(colour) : clubAvatarColour(clubId),
        className,
      )}
    >
      {clubInitials(name)}
    </span>
  )
}
