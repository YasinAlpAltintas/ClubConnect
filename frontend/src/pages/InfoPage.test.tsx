import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import InfoPage from './InfoPage'

describe('InfoPage (INC-67)', () => {
  it('shows the page title, a coming-soon text, the footer and a back button', async () => {
    const onBack = vi.fn()
    render(<InfoPage kind="terms" onBack={onBack} />)

    expect(screen.getByRole('heading', { level: 1, name: 'Terms' })).toBeInTheDocument()
    expect(screen.getByText(/being written/)).toBeInTheDocument()
    expect(screen.getByTestId('site-footer')).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('info-page-back'))
    expect(onBack).toHaveBeenCalledOnce()
  })
})
