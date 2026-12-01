/**
 * LiveQuizJoin.jsx — Public student entry screen.
 *
 * Accessible via QR code at /live-quiz/join/:gameId
 * Students enter a nickname and join the lobby.
 */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Gamepad2, Hourglass, Rocket, CircleAlert } from 'lucide-react'
import { joinLiveGame } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { Alert, AlertDescription } from '../../components/ui/alert'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Input } from '../../components/ui/input'

const COLORS = ['#b5542c', '#c08a1e', '#5d8148', '#a85b47']

export default function LiveQuizJoin() {
  const { gameId } = useParams()
  const navigate = useNavigate()
  const auth = useAuth() || {}
  const { studentId } = auth
  const [nickname, setNickname] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // If not logged in, redirect to student login
  if (!studentId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 font-[Inter,'Segoe_UI',sans-serif]">
        <Card className="w-full max-w-[440px] rounded-3xl p-8 text-center shadow-lg">
          <h2 className="mb-4 text-2xl font-bold">Please Sign In First</h2>
          <p className="mb-6 text-muted-foreground">
            Sign in with your student account, then you can join this quiz right away.
          </p>
          <Button
            onClick={() => navigate(`/join?redirect=/live-quiz/join/${gameId}`)}
            className="px-6 py-3 text-base font-semibold"
          >
            Go to Sign In
          </Button>
        </Card>
      </div>
    )
  }

  async function handleJoin(e) {
    e.preventDefault()
    const name = nickname.trim()
    if (!name) return setError('Please choose a name to show in the game.')
    if (name.length > 32) return setError('That name is a bit long. Please keep it to 32 letters or less.')
    setError('')
    setLoading(true)
    try {
      const result = await joinLiveGame(gameId, name, studentId)
      // Store participant info for the play screen
      sessionStorage.setItem(`lq_participant_${gameId}`, JSON.stringify(result))
      navigate(`/live-quiz/play/${gameId}`)
    } catch (err) {
      setError(err.message || 'We could not join just now. Please check with your teacher and try again.')
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background p-6 font-[Inter,'Segoe_UI',sans-serif]">
      {/* Back button */}
      <Button
        variant="outline"
        size="sm"
        onClick={() => navigate('/join')}
        className="absolute left-5 top-5 gap-1.5 rounded-[10px] px-3.5 py-2 text-[0.85rem] font-semibold text-muted-foreground"
      >
        <ArrowLeft className="h-[15px] w-[15px]" />
        Back
      </Button>

      <div className="w-full max-w-[440px] text-center">
        {/* Logo / Title */}
        <div className="mb-8">
          <div className="mb-[18px] inline-flex h-[72px] w-[72px] items-center justify-center rounded-[20px] bg-primary shadow-lg">
            <Gamepad2 className="h-9 w-9 text-white" />
          </div>
          <h1 className="mb-2 text-[2rem] font-extrabold tracking-[-0.03em] text-foreground">
            Let&apos;s Play Together
          </h1>
          <p className="m-0 text-[0.95rem] text-muted-foreground">
            Pick a fun name - that is how friends will see you
          </p>
        </div>

        <Card className="rounded-3xl shadow-lg">
          <CardContent className="grid gap-[18px] p-8 px-7">
            <form onSubmit={handleJoin} className="grid gap-[18px] text-left">
              <div className="grid gap-2">
                <label className="text-[0.88rem] font-semibold text-muted-foreground">
                  What should we call you?
                </label>
                <Input
                  autoFocus
                  id="nickname-input"
                  type="text"
                  maxLength={32}
                  placeholder="e.g. BrightStar42"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="h-[52px] rounded-[14px] border bg-muted px-[18px] text-[1.1rem]"
                />
                {error && (
                  <Alert className="border-0 bg-transparent p-0">
                    <AlertDescription className="inline-flex items-center gap-2 text-[0.84rem] font-semibold text-primary">
                      <CircleAlert className="h-4 w-4" />
                      <span>{error}</span>
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {/* Color dots decoration */}
              <div className="flex justify-center gap-2">
                {COLORS.map((c, i) => (
                  <div key={i} className="h-3.5 w-3.5 rounded-full opacity-95" style={{ background: c, boxShadow: `0 0 0 4px ${c}22` }} />
                ))}
              </div>

              <Button
                type="submit"
                id="join-game-btn"
                disabled={loading || !nickname.trim()}
                className="h-[52px] gap-2 rounded-[14px] text-[1.05rem] font-extrabold"
              >
                {loading ? <><Hourglass className="h-[18px] w-[18px]" /><span>Joining you in…</span></> : <><Rocket className="h-[18px] w-[18px]" /><span>I&apos;m Ready - Join</span></>}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="mt-5 text-[0.8rem] text-muted-foreground">
          Brought to you by LearnLocal
        </p>
      </div>
    </div>
  )
}
