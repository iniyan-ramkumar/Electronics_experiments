import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

async function enterDemo(user: ReturnType<typeof userEvent.setup>, pin = '1234') {
  await user.click(await screen.findByRole('button', { name: /try demo mode/i }))
  await user.type(await screen.findByLabelText('PIN'), pin)
  await user.click(screen.getByRole('button', { name: 'Unlock' }))
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('App (demo device)', () => {
  it('shows connect screen first', async () => {
    render(<App />)
    expect(await screen.findByText('Home Electronics Lab')).toBeInTheDocument()
    expect(screen.getByLabelText('Device address')).toBeInTheDocument()
  })

  it('rejects a wrong PIN, accepts the right one', async () => {
    const user = userEvent.setup()
    render(<App />)
    await enterDemo(user, '0000')
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong PIN')
    await user.type(screen.getByLabelText('PIN'), '1234')
    await user.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByRole('switch', { name: 'LED 1' })).toBeInTheDocument()
    expect(screen.getByTestId('status')).toHaveTextContent('Demo')
  })

  it('toggles each LED independently', async () => {
    const user = userEvent.setup()
    render(<App />)
    await enterDemo(user)
    const led1 = await screen.findByRole('switch', { name: 'LED 1' })
    const led2 = screen.getByRole('switch', { name: 'LED 2' })
    expect(led1).toHaveAttribute('aria-checked', 'false')
    await user.click(led1)
    await waitFor(() => expect(led1).toHaveAttribute('aria-checked', 'true'))
    expect(led2).toHaveAttribute('aria-checked', 'false')
    await waitFor(() => expect(led1).toBeEnabled()) // request finished
    await user.click(led2)
    await waitFor(() => expect(led2).toBeEnabled())
    await user.click(led1)
    await waitFor(() => expect(led1).toHaveAttribute('aria-checked', 'false'))
    await waitFor(() => expect(led2).toHaveAttribute('aria-checked', 'true'))
  })

  it('lets the user choose 1 or 2 outputs in settings', async () => {
    const user = userEvent.setup()
    render(<App />)
    await enterDemo(user)
    await screen.findByRole('switch', { name: 'LED 2' })
    await user.click(screen.getByRole('button', { name: /settings/i }))
    await user.click(screen.getByRole('radio', { name: '1' }))
    await user.click(screen.getByRole('button', { name: /home/i }))
    expect(screen.getAllByRole('switch')).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem('lab.settings.v1')!).outputCount).toBe(1)
  })

  it('renames an output and picks a theme/accent', async () => {
    const user = userEvent.setup()
    render(<App />)
    await enterDemo(user)
    await user.click(await screen.findByRole('button', { name: /settings/i }))
    const name = screen.getByLabelText('Name of output 1')
    await user.clear(name); await user.type(name, 'Desk lamp')
    await user.click(screen.getByRole('radio', { name: 'Dark' }))
    await user.click(screen.getByRole('radio', { name: 'Sunset' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.dataset.accent).toBe('sunset')
    await user.click(screen.getByRole('button', { name: /home/i }))
    expect(screen.getByRole('switch', { name: 'Desk lamp' })).toBeInTheDocument()
  })

  it('locks and requires PIN again', async () => {
    const user = userEvent.setup()
    render(<App />)
    await enterDemo(user)
    await user.click(await screen.findByRole('button', { name: /settings/i }))
    await user.click(screen.getByRole('button', { name: /lock now/i }))
    expect(await screen.findByLabelText('PIN')).toBeInTheDocument()
  })

  it('changes the PIN and forces re-login with the new one', async () => {
    const user = userEvent.setup()
    render(<App />)
    await enterDemo(user)
    await user.click(await screen.findByRole('button', { name: /settings/i }))
    await user.type(screen.getByLabelText('Current PIN'), '1234')
    await user.type(screen.getByLabelText('New PIN'), '4321')
    await user.click(screen.getByRole('button', { name: 'Change PIN' }))
    const pin = await screen.findByLabelText('PIN')
    await user.type(pin, '4321')
    await user.click(screen.getByRole('button', { name: 'Unlock' }))
    expect(await screen.findByRole('switch', { name: 'LED 1' })).toBeInTheDocument()
  })
})
