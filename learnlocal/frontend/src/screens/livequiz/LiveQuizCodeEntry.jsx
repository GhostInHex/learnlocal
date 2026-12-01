/**
 * LiveQuizCodeEntry.jsx — Student entry point at /join
 *
 * Students type the 6-digit PIN the teacher wrote on the board.
 * On success, they are redirected to the nickname screen.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Gamepad2, Hourglass, CircleAlert } from 'lucide-react'
import { findGameByCode } from '../../api/client'
import { Alert, AlertDescription } from '../../components/ui/alert'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Input } from '../../components/ui/input'
import { cn } from '../../lib/utils'

export default function LiveQuizCodeEntry() {
  const navigate = useNavigate()
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const code = digits.join('')

  function handleInput(e) {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 6)
    const arr = raw.split('').concat(Array(6).fill('')).slice(0, 6)
    setDigits(arr)
    setError('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const clean = code.replace(/\s/g, '')
    if (clean.length !== 6) {
      setError('Please type all 6 numbers to continue.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const result = await findGameByCode(clean)
      navigate(`/live-quiz/join/${result.game_id}`)
    } catch (err) {
      setError(err.message || 'We could not find that game. Please check the code and try again.')
      setLoading(false)
    }
  }

  const formatted = `${code.slice(0, 3)}${code.length > 3 ? ' ' + code.slice(3) : ''}`

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-background p-6 font-[Inter,'Segoe_UI',sans-serif]">
      <Button
        variant="outline"
        size="sm"
        onClick={() => navigate('/')}
        className="absolute left-5 top-5 gap-1.5 rounded-[10px] px-3.5 py-2 text-[0.85rem] font-semibold text-muted-foreground"
      >
        <ArrowLeft className="h-[15px] w-[15px]" />
        Back
      </Button>

      <div className="w-full max-w-[420px] text-center">
        <div className="mb-8">
          <div className="mb-[22px] inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-primary shadow-lg">
            <Gamepad2 className="h-[42px] w-[42px] text-white" />
          </div>

          <h1 className="mb-2.5 text-[2.2rem] font-black tracking-[-0.03em] text-foreground">
            Jump Into a Quiz
          </h1>
          <p className="mb-9 text-base leading-relaxed text-muted-foreground">
            Your teacher has a <strong className="text-foreground">6-number code</strong> for you.<br />
            Type it in below to get started
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-5">
          <div className="relative">
            <Input
              id="pin-input"
              type="text"
              inputMode="numeric"
              autoFocus
              autoComplete="off"
              maxLength={7}
              value={formatted.trim()}
              onChange={handleInput}
              placeholder="000 000"
              className={cn(
                'h-[90px] rounded-[20px] border-2 bg-card text-center text-[3rem] font-black tracking-[0.25em] outline-none transition-colors placeholder:text-muted-foreground/60',
                error ? 'border-primary' : code.length === 6 ? 'border-[hsl(var(--success))]' : 'border-border'
              )}
            />
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className={cn('h-1.5 w-1.5 rounded-full transition-colors', i < code.length ? 'bg-[hsl(var(--success))]' : 'bg-border')}
                />
              ))}
            </div>
          </div>

          {error && (
            <Alert className="inline-flex items-center gap-2 border bg-accent px-4 py-3 text-left text-[0.9rem] font-semibold text-primary">
              <CircleAlert className="h-4 w-4 shrink-0" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Button
            type="submit"
            id="enter-code-btn"
            disabled={loading || code.length < 6}
            className="h-[58px] gap-2 rounded-2xl text-[1.1rem] font-extrabold tracking-[0.02em]"
          >
            {loading ? <><Hourglass className="h-[18px] w-[18px]" /><span>Looking for your game…</span></> : <><ArrowRight className="h-[18px] w-[18px]" /><span>Join the Fun</span></>}
          </Button>
        </form>

        <p className="mt-7 text-[0.82rem] leading-relaxed text-muted-foreground">
          You will see the code on your teacher&apos;s screen.<br />
          Just type it in - no extra steps.
        </p>
      </div>
    </div>
  )
}
