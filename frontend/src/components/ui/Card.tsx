import { type HTMLAttributes } from 'react'
import { cn } from './cn'

export type CardPadding = 'none' | 'sm' | 'md' | 'lg'
export type CardElement = 'div' | 'section' | 'article' | 'aside' | 'li'

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: CardElement
  padding?: CardPadding
  /** Lifts the card slightly on hover, for clickable or navigable cards. */
  interactive?: boolean
  /** Uses the raised background, for cards inside other cards. */
  nested?: boolean
  /** Highlights the card with a primary-coloured border, e.g. the active club. */
  selected?: boolean
}

const PADDINGS: Record<CardPadding, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
}

export default function Card({
  as: Element = 'div',
  padding = 'lg',
  interactive = false,
  nested = false,
  selected = false,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Element
      className={cn(
        selected ? 'ring-2 ring-aurora-primary' : 'ring-1 ring-aurora-border',
        // Pick exactly one radius/background per variant: conflicting utilities would be
        // resolved by CSS order, not by class order.
        nested ? 'rounded-xl bg-aurora-elevated' : 'rounded-2xl bg-aurora-surface shadow-aurora-1',
        PADDINGS[padding],
        interactive &&
          'transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-aurora-2 hover:ring-aurora-primary/30 motion-reduce:transform-none motion-reduce:transition-none',
        className,
      )}
      {...rest}
    >
      {children}
    </Element>
  )
}
