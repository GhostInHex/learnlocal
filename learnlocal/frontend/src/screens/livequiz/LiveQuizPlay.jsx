/**
 * LiveQuizPlay.jsx — Student gameplay screen (waiting + questions + results).
 *
 * Handles the full student game lifecycle in one component:
 * - lobby: waiting for host to start
 * - quiz: 4-choice answer buttons + countdown
 * - result: final score + rank
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CircleCheck, CircleX, Gamepad2, Hourglass, LogOut, Medal, Pencil, Star, Trophy } from 'lucide-react'
import { submitLiveAnswer, getLiveGameResults, getLiveGameState } from '../../api/client'
import { useLiveQuizSocket } from '../../hooks/useLiveQuizSocket'
import { useAuth } from '../../context/AuthContext'
import { completeLiveParticipantGame, linkLiveParticipantStudent } from '../../api/client'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Alert, AlertDescription } from '../../components/ui/alert'

const CHOICE_STYLES = [
  { bg: '#b5542c', badge: '#b5542c', label: 'A' },
  { bg: '#c08a1e', badge: '#c08a1e', label: 'B' },
  { bg: '#5d8148', badge: '#5d8148', label: 'C' },
  { bg: '#a85b47', badge: '#a85b47', label: 'D' },
]

function CountdownRing({ seconds, total }) {
  const radius = 45
  const circumference = 2 * Math.PI * radius
  const progress = seconds / total
  const offset = circumference * (1 - progress)
  const color = seconds > 15 ? '#b5542c' : seconds > 10 ? '#c08a1e' : seconds > 5 ? '#5d8148' : '#a85b47'
  const bgColor = seconds > 15 ? '#b5542c' : seconds > 10 ? '#c08a1e' : seconds > 5 ? '#5d8148' : '#a85b47'

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={140} height={140} className="-rotate-90">
        <circle cx={70} cy={70} r={radius} fill="none" stroke="var(--border)" strokeWidth={6} opacity={0.3} />
        <circle
          cx={70} cy={70} r={radius}
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s', filter: `drop-shadow(0 0 8px ${color}60)` }}
        />
      </svg>
      <div className="absolute flex flex-col items-center justify-center gap-1">
        <div className="text-[2.2rem] font-black" style={{ color, textShadow: `0 0 12px ${color}40` }}>
          {seconds}
        </div>
        <div className="text-[0.7rem] font-bold uppercase tracking-[0.05em] text-muted-foreground">
          seconds left
        </div>
      </div>
    </div>
  )
}

export default function LiveQuizPlay() {
  const { gameId } = useParams()
  const navigate = useNavigate()
  const { studentId } = useAuth() || {}
  const { state: wsState, connected } = useLiveQuizSocket(gameId)

  const [participant, setParticipant] = useState(null)
  const [phase, setPhase] = useState('lobby')
  const [gameInfo, setGameInfo] = useState(null)
  const [answered, setAnswered] = useState(false)
  const [myAnswer, setMyAnswer] = useState(null)
  const [myScore, setMyScore] = useState(0)
  const [totalScore, setTotalScore] = useState(0)
  const [results, setResults] = useState(null)
  const [timeLeft, setTimeLeft] = useState(20)
  const [answerRevealed, setAnswerRevealed] = useState(false)
  const [currentQIndex, setCurrentQIndex] = useState(0)
  const [isKicked, setIsKicked] = useState(false)
  const timerRef = useRef(null)

  // Restore participant from sessionStorage and fetch initial game state
  useEffect(() => {
    const stored = sessionStorage.getItem(`lq_participant_${gameId}`)
    if (!stored) {
      navigate(`/live-quiz/join/${gameId}`, { replace: true })
      return
    }
    try {
      setParticipant(JSON.parse(stored))
    } catch {
      navigate(`/live-quiz/join/${gameId}`, { replace: true })
      return
    }
    // Fetch current state immediately so we don't show lobby if game already started
    getLiveGameState(gameId).then((data) => {
      setPhase(data.phase)
      setCurrentQIndex(data.current_question_index ?? 0)
      setAnswerRevealed(data.is_answer_revealed ?? false)
      setGameInfo(data)
      if (data.phase === 'result') loadResults()
    }).catch(() => {})
  }, [gameId, navigate])

  useEffect(() => {
    if (!participant?.participant_id || !studentId) return
    if (participant.student_id === studentId) return
    linkLiveParticipantStudent(gameId, participant.participant_id, studentId)
      .then(() => {
        setParticipant((prev) => (prev ? { ...prev, student_id: studentId } : prev))
        sessionStorage.setItem(`lq_participant_${gameId}`, JSON.stringify({ ...participant, student_id: studentId }))
      })
      .catch(() => {})
  }, [participant, studentId, gameId])

  // Process WebSocket state updates
  useEffect(() => {
    if (!wsState) return

    if (wsState.type === 'participant_kicked') {
      // Check if this is me being kicked
      if (participant && wsState.participant_id === participant.participant_id) {
        setIsKicked(true)
      }
      return
    }

    if (wsState.type === 'answer_submitted') {
      setGameInfo((prev) => ({ ...prev, answer_count: wsState.answer_count }))
      return
    }

    if (wsState.type === 'game_state') {
      const newPhase = wsState.phase
      const newQIndex = wsState.current_question_index ?? 0
      const revealed = wsState.is_answer_revealed ?? false

      // Detect question change — reset answered state
      if (newQIndex !== currentQIndex) {
        setAnswered(false)
        setMyAnswer(null)
        setTimeLeft(20)
        setAnswerRevealed(false)
        setCurrentQIndex(newQIndex)
      }

      setPhase(newPhase)
      setAnswerRevealed(revealed)

      if (newPhase === 'result') {
        clearInterval(timerRef.current)
        loadResults()
      }

      setGameInfo((prev) => ({ ...prev, ...wsState }))

      // Fetch full question data (with choices) only for quiz phase
      if (newPhase === 'quiz') {
        getLiveGameState(gameId).then((data) => {
          setGameInfo(data)
        }).catch(() => {})
      }
    }
  }, [wsState, currentQIndex, gameId])

  // Countdown timer — starts on each new question, stops when answered/revealed/done
  useEffect(() => {
    if (phase !== 'quiz' || answerRevealed || answered) {
      clearInterval(timerRef.current)
      return
    }
    // Only reset to 20 when the question actually changes (currentQIndex drives this)
    setTimeLeft(20)
    timerRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(timerRef.current)
          return 0
        }
        return t - 1
      })
    }, 1000)
    return () => clearInterval(timerRef.current)
  }, [phase, currentQIndex, answerRevealed, answered])

  async function loadResults() {
    try {
      const data = await getLiveGameResults(gameId)
      setResults(data)
      // Find my rank & score
      if (participant && data.leaderboard) {
        const me = data.leaderboard.find((p) => p.participant_id === participant.participant_id)
        if (me) setTotalScore(me.total_score)
      }
    } catch (_) {}
  }

  const finalizeParticipation = useCallback(async () => {
    if (!participant?.participant_id) return
    try {
      await completeLiveParticipantGame(gameId, participant.participant_id)
    } catch (_) {}
  }, [participant, gameId])

  const handleAnswer = useCallback(async (choiceIndex) => {
    if (answered || answerRevealed || !participant) return
    setAnswered(true)
    setMyAnswer(choiceIndex)
    clearInterval(timerRef.current)
    try {
      const res = await submitLiveAnswer(gameId, participant.participant_id, choiceIndex)
      setMyScore(res.score || 0)
      setTotalScore((prev) => prev + (res.score || 0))
      if ((gameInfo?.question_count ?? 0) > 0 && currentQIndex + 1 >= (gameInfo?.question_count ?? 0)) {
        await finalizeParticipation()
      }
    } catch (err) {
      console.error('Answer submit issue:', err)
    }
  }, [answered, answerRevealed, participant, gameId, gameInfo?.question_count, currentQIndex])

  useEffect(() => {
    if (phase === 'result') {
      finalizeParticipation()
    }
  }, [phase, finalizeParticipation])

  useEffect(() => {
    return () => {
      sessionStorage.removeItem(`lq_participant_${gameId}`)
    }
  }, [gameId])

  // Show kicked modal
  if (isKicked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 font-[Inter,'Segoe_UI',sans-serif]">
        <Card className="w-full max-w-[400px] rounded-[20px] p-10 px-8 text-center shadow-[0_20px_60px_rgba(0,0,0,0.15)]">
          <div className="mx-auto mb-6 grid h-[72px] w-[72px] place-items-center rounded-2xl bg-accent text-accent-foreground">
            <LogOut className="h-10 w-10" />
          </div>
          <h2 className="mb-3 text-2xl font-extrabold text-foreground">
            Time to Head Back
          </h2>
          <p className="mb-7 text-[0.95rem] leading-relaxed text-muted-foreground">
            Your teacher has ended your turn in this quiz. You are welcome to join the next game with a new code.
          </p>
          <Button
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[0.9rem] font-bold"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Button>
        </Card>
      </div>
    )
  }

  // ── LOBBY SCREEN ─────────────────────────────────────────────
  if (phase === 'lobby') {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-background p-6 font-[Inter,'Segoe_UI',sans-serif]">
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate('/')}
          className="absolute left-5 top-5 gap-1.5 rounded-[10px] px-3.5 py-2 text-[0.85rem] font-semibold text-muted-foreground"
        >
          <ArrowLeft className="h-[15px] w-[15px]" />
          Home
        </Button>

        <div className="max-w-[420px] text-center">
          <div className="mb-8">
            <div className="mb-6 inline-flex h-20 w-20 items-center justify-center rounded-[20px] bg-accent text-accent-foreground shadow-[0_8px_24px_rgba(181,84,44,0.125)]">
              <Gamepad2 className="h-10 w-10" />
            </div>
            <h1 className="mb-3 text-[2.2rem] font-black tracking-[-0.02em] text-foreground">
              You Are In - Get Ready!
            </h1>
            <p className="m-0 text-base leading-relaxed text-muted-foreground">
              Hang tight - your teacher will begin very soon…
            </p>
          </div>

          <div className="mb-7 inline-block rounded-[20px] border-2 border-primary bg-card px-7 py-7 shadow-[0_8px_24px_rgba(181,84,44,0.125)]">
            <div className="mb-2.5 text-[0.8rem] font-extrabold uppercase tracking-[0.08em] text-muted-foreground">
              Playing as
            </div>
            <div className="text-[1.9rem] font-black tracking-[0.02em] text-primary">
              {participant?.nickname || '…'}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2.5">
            <div className="h-2.5 w-2.5 rounded-full animate-pulse" style={{ background: connected ? 'hsl(var(--success))' : 'hsl(var(--primary))' }} />
            <span className="text-[0.9rem] font-medium text-muted-foreground">
              {connected ? 'Connected - you are all set' : 'Getting you back in…'}
            </span>
          </div>
        </div>

        <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>
      </div>
    )
  }

  // ── QUIZ SCREEN ──────────────────────────────────────────────
  if (phase === 'quiz') {
    const currentQ = gameInfo?.current_question
    const choices = currentQ?.choices || []
    const currentChoice = myAnswer !== null ? choices[myAnswer] : null
    const statusIcon = answered && myAnswer !== null
      ? (answerRevealed
        ? (currentChoice?.is_correct
          ? <CircleCheck className="h-11 w-11" />
          : <CircleX className="h-11 w-11" />)
        : <Pencil className="h-11 w-11" />)
      : <Hourglass className="h-11 w-11" />
    const statusColor = answered && myAnswer !== null
      ? (answerRevealed
        ? (currentChoice?.is_correct ? 'hsl(var(--success))' : 'hsl(var(--primary))')
        : 'hsl(var(--primary))')
      : 'hsl(var(--muted-foreground))'

    return (
      <div className="flex min-h-screen flex-col bg-background font-[Inter,'Segoe_UI',sans-serif]">
        {/* Header bar */}
        <div className="flex items-center justify-between border-b bg-card px-5 py-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/')}
            className="gap-1.5 px-2 py-1 text-[0.85rem] font-semibold text-muted-foreground"
          >
            <ArrowLeft className="h-[15px] w-[15px]" />
          </Button>
          <span className="text-[0.85rem] font-semibold text-foreground">
            {participant?.nickname}
          </span>
          <Badge className="inline-flex items-center gap-2 rounded-[20px] bg-primary px-3.5 py-1 text-[0.88rem] font-extrabold text-primary-foreground hover:bg-primary">
            <Star className="h-4 w-4" />
            <span>{totalScore.toLocaleString()}</span>
          </Badge>
        </div>

        {/* Question body */}
        <div className="mx-auto flex w-full max-w-[900px] flex-1 flex-col gap-8 px-7 py-8">
          {/* Timer + question */}
          <div className="flex items-start gap-9">
            <div className="mt-3 shrink-0">
              {!answered && !answerRevealed && (
                <CountdownRing seconds={timeLeft} total={20} />
              )}
              {(answered || answerRevealed) && (
                <div
                  className="grid h-[140px] w-[140px] place-items-center rounded-[20px] bg-card shadow-[0_8px_20px_rgba(0,0,0,0.08)]"
                  style={{ color: statusColor }}
                >
                  {statusIcon}
                </div>
              )}
            </div>

            <div className="flex-1 pt-2">
              <div className="mb-3.5 text-[0.8rem] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                Question {(gameInfo?.current_question_index ?? 0) + 1} of {gameInfo?.question_count ?? '?'}
              </div>
              <h2 className="m-0 text-[1.65rem] font-extrabold leading-[1.35] tracking-[-0.01em] text-foreground">
                {currentQ?.body || 'Getting your question…'}
              </h2>
            </div>
          </div>

          {/* Answer feedback */}
          {answered && !answerRevealed && (
            <Alert className="inline-flex items-center justify-center gap-2.5 border-primary bg-accent px-5 py-3.5 text-center text-[0.95rem] font-bold text-primary">
              <CircleCheck className="h-5 w-5" />
              <AlertDescription>Got it - your answer is in. Hold on for the next moment.</AlertDescription>
            </Alert>
          )}

          {answered && answerRevealed && (
            <Alert
              className="inline-flex items-center justify-center gap-2.5 px-5 py-3.5 text-center font-extrabold"
              style={{
                background: myScore > 0 ? 'rgba(44, 155, 125, 0.15)' : 'rgba(181, 84, 44, 0.15)',
                borderColor: myScore > 0 ? 'hsl(var(--success))' : 'hsl(var(--primary))',
                color: myScore > 0 ? 'hsl(var(--success))' : 'hsl(var(--primary))',
              }}
            >
              {myScore > 0 ? <><CircleCheck className="h-5 w-5" /><AlertDescription>Yes! Great thinking! +{myScore} points</AlertDescription></> : <AlertDescription>Not quite - great effort, let&apos;s keep going.</AlertDescription>}
            </Alert>
          )}

          {/* Choice buttons */}
          <div className="mt-auto grid grid-cols-2 gap-[18px] pb-5">
            {choices.map((choice, i) => {
              const style = CHOICE_STYLES[i] || CHOICE_STYLES[0]
              const isMyChoice = myAnswer === i
              const isCorrect = choice.is_correct
              const selectedBorder = isMyChoice ? `4px solid ${style.badge}` : '4px solid transparent'
              let opacity = 1
              if (answerRevealed && !isCorrect) opacity = 0.3
              if (answered && !isMyChoice && !answerRevealed) opacity = 0.4

              return (
                <button
                  key={i}
                  id={`choice-${i}`}
                  onClick={() => handleAnswer(i)}
                  disabled={answered || answerRevealed || timeLeft === 0}
                  className="flex min-h-[92px] items-center gap-3.5 rounded-[20px] px-4 py-5 text-left text-[1.02rem] font-extrabold text-white transition-all hover:scale-[1.02]"
                  style={{
                    background: style.bg,
                    border: selectedBorder,
                    opacity,
                    boxShadow: isMyChoice ? `0 12px 28px ${style.badge}50` : 'var(--shadow)',
                    transform: isMyChoice ? 'scale(1.01)' : 'scale(1)',
                    position: 'relative',
                    overflow: 'hidden',
                    cursor: answered || answerRevealed || timeLeft === 0 ? 'default' : 'pointer',
                  }}
                >
                  <span className="grid min-w-10 shrink-0 place-items-center rounded-xl bg-white/25 px-0 py-1.5 text-[1.4rem] font-black leading-none">
                    {style.label}
                  </span>
                  <span className="flex-1 leading-snug">{choice.text}</span>
                  {answerRevealed && isCorrect && (
                    <span className="ml-auto flex items-center">
                      <CircleCheck className="h-5 w-5" />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  // ── RESULTS SCREEN ───────────────────────────────────────────
  if (phase === 'result') {
    const leaderboard = results?.leaderboard || []
    const myRank = participant
      ? leaderboard.findIndex((p) => p.participant_id === participant.participant_id) + 1
      : 0
    const totalQs = results?.question_count || 0

    return (
      <div className="flex min-h-screen flex-col items-center bg-background px-5 py-8 font-[Inter,'Segoe_UI',sans-serif]">
        <div className="w-full max-w-[480px]">
          {/* Back button */}
          <div className="mb-6">
            <Button
              variant="outline"
              onClick={() => navigate('/')}
              className="gap-2 rounded-xl px-4 py-2.5 text-[0.9rem] font-semibold"
            >
              <ArrowLeft className="h-4 w-4" />
              Home
            </Button>
          </div>

          {/* Results header */}
          <div className="mb-8 text-center">
            <div className="mb-4 animate-bounce"><Trophy className="mx-auto h-14 w-14 text-primary" /></div>
            <h1 className="mb-2 text-[2.4rem] font-black tracking-[-0.02em] text-foreground">
              Well Played, Everyone!
            </h1>
            <p className="m-0 text-[0.95rem] font-medium text-muted-foreground">
              {gameInfo?.quiz_title || 'Class Quiz'} - {leaderboard.length} friend{leaderboard.length !== 1 ? 's' : ''} played
            </p>
          </div>

          {/* Your Score Card */}
          {myRank > 0 && (
            <Card className="mb-7 rounded-3xl border-2 border-primary bg-accent px-8 py-7 text-center shadow-[0_12px_32px_rgba(181,84,44,0.15)]">
              <div className="mb-3 text-[0.8rem] font-extrabold uppercase tracking-[0.07em] text-muted-foreground">
                How You Did
              </div>
              <div className="mb-4 flex items-center justify-center gap-4">
                <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary text-[1.6rem] font-black text-primary-foreground">
                  {myRank === 1 ? <Trophy className="h-8 w-8" /> : myRank === 2 ? <Medal className="h-8 w-8" /> : myRank === 3 ? <Medal className="h-8 w-8" /> : myRank}
                </div>
                <div>
                  <div className="text-[0.95rem] font-semibold text-foreground">
                    #{myRank} {myRank === 1 ? 'Top Spot' : myRank === 2 ? 'Second Spot' : myRank === 3 ? 'Third Spot' : `Spot ${myRank}`}
                  </div>
                  <div className="mt-1 text-[0.85rem] text-muted-foreground">
                    {participant?.nickname}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-black/15 p-4">
                <div>
                  <div className="mb-2 text-xs font-bold uppercase tracking-[0.06em] text-muted-foreground">
                    Your Points
                  </div>
                  <div className="text-[1.8rem] font-black text-foreground">
                    {totalScore.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-xs font-bold uppercase tracking-[0.06em] text-muted-foreground">
                    Answered Well
                  </div>
                  <div className="text-[1.8rem] font-black text-foreground">
                    {(results?.leaderboard?.find((p) => p.participant_id === participant?.participant_id)?.correct_count || 0)}/{totalQs}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Celebration Board */}
          <Card className="overflow-hidden rounded-[20px] p-0 shadow-lg">
            <div className="border-b px-5 py-4 text-[0.85rem] font-bold uppercase tracking-[0.06em] text-muted-foreground">
              Celebration Board
            </div>
            {leaderboard.slice(0, 10).map((p, i) => {
              const isMe = participant && p.participant_id === participant.participant_id
              const medalIcons = [<Trophy key={0} className="h-4 w-4" />, <Medal key={1} className="h-4 w-4" />, <Medal key={2} className="h-4 w-4" />]
              return (
                <div
                  key={p.participant_id}
                  className="flex items-center gap-3.5 border-b px-5 py-4 last:border-b-0"
                  style={{ background: isMe ? 'var(--accent-soft)' : 'transparent' }}
                >
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border text-base font-black" style={{ background: i === 0 ? 'hsl(var(--primary))' : i === 1 ? '#c08a1e' : i === 2 ? '#5d8148' : 'hsl(var(--muted))', color: i < 3 ? '#fff' : 'hsl(var(--muted-foreground))', borderColor: 'hsl(var(--border))' }}>
                    {i < 3 ? medalIcons[i] : (i + 1)}
                  </div>
                  <div className="flex-1">
                    <div className="text-[0.95rem]" style={{ color: isMe ? 'hsl(var(--primary))' : 'hsl(var(--foreground))', fontWeight: isMe ? 800 : 600 }}>
                      {p.nickname}{isMe && " (that's you!)"}
                    </div>
                    <div className="text-[0.8rem] text-muted-foreground">
                      {p.correct_count}/{totalQs} answered well
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <div className="text-[0.95rem] font-extrabold text-primary">
                      {p.total_score.toLocaleString()}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      points
                    </div>
                  </div>
                </div>
              )
            })}
          </Card>

          <p className="mt-6 text-center text-[0.85rem] font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-2"><CircleCheck className="h-4 w-4" />Wonderful effort today - keep exploring and growing</span>
          </p>
        </div>
      </div>
    )
  }

  return null
}
