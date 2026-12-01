/**
 * LiveQuizHost.jsx — Teacher game control screen.
 *
 * Handles all three host phases in one component:
 * - lobby: waiting room, player list, QR code
 * - quiz: current question display, live answer stats bar chart, controls
 * - result: final leaderboard with confetti
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CircleCheck, ClipboardList, Eye, Gamepad2, Hourglass, Medal, Rocket, Trophy, X } from 'lucide-react'
import {
  getLiveGameState,
  getLiveGameResults,
  nextLiveQuestion,
  revealLiveAnswer,
  endLiveGame,
  kickLiveParticipant,
} from '../../api/client'
import { useLiveQuizSocket } from '../../hooks/useLiveQuizSocket'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Progress } from '../../components/ui/progress'
import { cn } from '../../lib/utils'

const CHOICE_COLORS = ['#b5542c', '#c08a1e', '#5d8148', '#a85b47']
const CHOICE_LABELS = ['A', 'B', 'C', 'D']

function AnswerBar({ choice, count, total, isCorrect, label, color }) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2.5">
      <div className="relative flex h-40 w-full flex-col justify-end overflow-hidden rounded-b-none rounded-t-xl bg-muted">
        <div
          className="relative w-full rounded-b-none rounded-t-xl transition-all"
          style={{
            background: color,
            height: `${Math.max(pct, 2)}%`,
            transition: 'height 0.6s cubic-bezier(.22,1,.36,1)',
            boxShadow: `0 4px 12px ${color}40`,
          }}>
          <div
            className="absolute inset-x-0 text-center text-[1.4rem] font-black"
            style={{ top: -32, color, textShadow: '0 1px 2px rgba(0,0,0,0.1)' }}
          >
            {count}
          </div>
        </div>
      </div>
      <div
        className="flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[0.9rem] font-extrabold text-white"
        style={{ background: color, boxShadow: `0 4px 12px ${color}40` }}
      >
        <span className="text-base">{label}</span>
        {isCorrect && <CircleCheck className="h-4 w-4" />}
      </div>
    </div>
  )
}

export default function LiveQuizHost() {
  const { gameId } = useParams()
  const navigate = useNavigate()
  const { state: wsState, connected } = useLiveQuizSocket(gameId)

  const [gameInfo, setGameInfo] = useState(null)
  const [phase, setPhase] = useState('lobby')
  const [joinCode, setJoinCode] = useState('')
  const [participants, setParticipants] = useState([])
  const [participantCount, setParticipantCount] = useState(0)
  const [answerCount, setAnswerCount] = useState(0)
  const [isRevealed, setIsRevealed] = useState(false)
  const [currentQIndex, setCurrentQIndex] = useState(0)
  const [results, setResults] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  // Current question's answer distribution (updated via WS answer_submitted events)
  const [answerDist, setAnswerDist] = useState({}) // { choiceIndex: count }

  const joinUrl = `${window.location.origin}/join`

  // Note: join_code is displayed on screen — students type it at /join

  // Initial load
  useEffect(() => {
    getLiveGameState(gameId)
      .then((data) => {
        setGameInfo(data)
        setPhase(data.phase)
        setJoinCode(data.join_code || '')
        setParticipantCount(data.participant_count)
        setAnswerCount(data.answer_count)
        setAnswerDist(data.answer_distribution || {})
        setIsRevealed(data.is_answer_revealed)
        setCurrentQIndex(data.current_question_index)
      })
      .catch(() => {
        alert('We could not find that game - it may have finished already.')
        navigate('/teacher')
      })
  }, [gameId, navigate])

  // Handle WebSocket messages
  useEffect(() => {
    if (!wsState) return

    if (wsState.type === 'participant_joined') {
      setParticipantCount(wsState.participant_count)
      setParticipants((prev) => [
        ...prev,
        { nickname: wsState.nickname, id: wsState.participant_id },
      ])
    }

    if (wsState.type === 'participant_kicked') {
      setParticipantCount(wsState.participant_count)
      setParticipants((prev) =>
        prev.filter((p) => p.id !== wsState.participant_id)
      )
    }

    if (wsState.type === 'game_state') {
      const newPhase = wsState.phase
      const newQIndex = wsState.current_question_index ?? 0

      if (newQIndex !== currentQIndex) {
        setAnswerDist({})
        setAnswerCount(0)
        setCurrentQIndex(newQIndex)
      }

      setPhase(newPhase)
      setParticipantCount(wsState.participant_count)
      setAnswerCount(wsState.answer_count ?? 0)
      setAnswerDist(wsState.answer_distribution || {})
      setIsRevealed(wsState.is_answer_revealed)

      if (newPhase === 'result') {
        getLiveGameResults(gameId).then(setResults).catch(() => {})
      }

      // Refresh game info for current question
      getLiveGameState(gameId).then((data) => {
        setGameInfo(data)
      }).catch(() => {})
    }

    if (wsState.type === 'answer_submitted') {
      setAnswerCount(wsState.answer_count ?? 0)
      setAnswerDist(wsState.answer_distribution || {})
    }
  }, [wsState])

  // Refresh answer distribution when answer is revealed
  useEffect(() => {
    if (isRevealed && gameInfo) {
      getLiveGameState(gameId).then((data) => {
        setGameInfo(data)
      }).catch(() => {})
    }
  }, [isRevealed])

  // Define these early so they can be used in dependencies
  const currentQ = gameInfo?.current_question
  const totalQ = gameInfo?.question_count || 0

  const handleNext = useCallback(async () => {
    setActionLoading(true)
    try {
      // If we're on the last question, end the game instead of advancing
      if (currentQIndex + 1 >= totalQ) {
        if (!window.confirm('Finish the game and show everyone how they did? All progress will be saved.')) {
          setActionLoading(false)
          return
        }
        await endLiveGame(gameId)
        // WebSocket will update phase to 'result' automatically
      } else {
        await nextLiveQuestion(gameId)
        setIsRevealed(false)
        setAnswerDist({})
        setAnswerCount(0)
      }
    } catch (err) {
      alert(err.message || 'That step did not go through. Please try again.')
    } finally {
      setActionLoading(false)
    }
  }, [gameId, currentQIndex, totalQ])

  const handleReveal = useCallback(async () => {
    setActionLoading(true)
    try {
      await revealLiveAnswer(gameId)
    } catch (err) {
      alert(err.message || 'We could not show the answer just now. Please try again.')
    } finally {
      setActionLoading(false)
    }
  }, [gameId])

  const handleBack = useCallback(async () => {
    // If a quiz is in progress, end it before leaving.
    if (phase === 'quiz') {
      if (!window.confirm('Leaving now will finish the game for everyone. Finish and show results?')) return
      setActionLoading(true)
      try {
        await endLiveGame(gameId)
      } catch (err) {
        alert(err.message || 'We could not finish the game just now. Please try again.')
        return
      } finally {
        setActionLoading(false)
      }
    }
    navigate('/teacher')
  }, [gameId, phase, navigate])

  const handleKick = useCallback(async (participantId, nickname) => {
    if (!window.confirm(`Take ${nickname} out of this quiz?`)) return
    try {
      await kickLiveParticipant(gameId, participantId)
      // Participant will be removed when WebSocket broadcasts the participant_kicked message
    } catch (err) {
      alert(err.message || 'We could not take that student out just now.')
    }
  }, [gameId])

  // ── LOBBY SCREEN ─────────────────────────────────────────────
  if (phase === 'lobby') {
    return (
      <div className="min-h-screen bg-background px-6 py-8 font-[Inter,'Segoe_UI',sans-serif] text-foreground">
        <div className="mx-auto max-w-[900px]">
          {/* Header */}
          <div className="mb-10 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="outline"
                onClick={() => navigate('/teacher')}
                className="gap-1.5 rounded-xl px-4 py-2.5 text-[0.9rem] font-semibold"
              >
                <ArrowLeft className="h-4 w-4" />
                My Dashboard
              </Button>
              <div>
                <h1 className="m-0 mb-2 inline-flex items-center gap-3 text-[2rem] font-black text-foreground">
                  <span className="grid h-12 w-12 place-items-center rounded-[14px] bg-accent">
                    <Gamepad2 className="h-7 w-7 text-primary-foreground" />
                  </span>
                  <span>{gameInfo?.quiz_title || 'Class Quiz'}</span>
                </h1>
                <div className="text-[0.95rem] font-medium text-muted-foreground">
                  {totalQ} questions to play • {participantCount} joined so far
                </div>
              </div>
            </div>
            <div className={cn(
              'flex items-center gap-3 rounded-xl px-4 py-2.5',
              connected ? 'bg-[rgba(44,155,125,0.1)]' : 'bg-accent'
            )}>
              <div className={cn(
                'h-2.5 w-2.5 rounded-full',
                connected ? 'bg-[hsl(var(--success))] animate-pulse' : 'bg-primary'
              )} />
              <span className={cn('text-[0.9rem] font-semibold', connected ? 'text-[hsl(var(--success))]' : 'text-primary')}>
                {connected ? 'Connected and Live' : 'Reconnecting for you…'}
              </span>
            </div>
          </div>

          <div className="grid items-start gap-8 md:grid-cols-[1fr_280px]">
            {/* Player list */}
            <Card className="rounded-3xl p-8 shadow-lg">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="m-0 text-base font-extrabold uppercase tracking-[0.08em] text-foreground">
                  Who Is Here
                </h2>
                <Badge className="rounded-full bg-primary px-3.5 py-1.5 text-[1.15rem] font-black text-primary-foreground hover:bg-primary">
                  {participantCount}
                </Badge>
              </div>
              <div className="grid min-h-[100px] grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3.5">
                {participants.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border-2 border-primary bg-accent px-3.5 py-3 text-[0.9rem] font-bold text-primary"
                    style={{ animation: `slideIn 0.3s ease ${idx * 0.05}s both` }}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-[0.9rem] font-black text-primary-foreground">
                        {p.nickname.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-[0.88rem] leading-snug [overflow-wrap:anywhere]">{p.nickname}</span>
                    </div>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleKick(p.id, p.nickname)}
                      className="h-9 w-9 shrink-0 rounded-lg border-primary text-primary hover:bg-primary hover:text-primary-foreground"
                      title="Take student out"
                    >
                      <X className="h-[18px] w-[18px]" />
                    </Button>
                  </div>
                ))}
                {participants.length === 0 && (
                  <div className="col-span-full px-0 py-5 text-center text-[0.95rem] text-muted-foreground">
                    No one has joined yet - share the big code on the right to invite your class.
                  </div>
                )}
              </div>
            </Card>

            {/* PIN card + start */}
            <div className="flex flex-col gap-5">
              <Card className="border-2 border-primary px-7 py-8 text-center shadow-[0_8px_24px_rgba(181,84,44,0.125)]">
                <div className="mb-4 text-[0.8rem] font-extrabold uppercase tracking-[0.1em] text-primary">
                  Join Code for Students
                </div>

                <div className="mb-5 font-mono text-[4.5rem] font-black leading-none tracking-[0.2em] text-primary">
                  {joinCode ? `${joinCode.slice(0,3)} ${joinCode.slice(3)}` : '······'}
                </div>

                <div className="rounded-[14px] border border-primary bg-accent px-4 py-3 text-[0.88rem] leading-relaxed text-foreground">
                  <div className="mb-1 text-[0.8rem] text-muted-foreground">Tell students to go to:</div>
                  <strong className="text-primary">{joinUrl}</strong>
                </div>
              </Card>

              <Button
                id="start-game-btn"
                onClick={handleNext}
                disabled={actionLoading}
                className="h-14 gap-2.5 rounded-2xl text-[1.05rem] font-black shadow-[0_8px_20px_rgba(181,84,44,0.25)] transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                {actionLoading ? <><Hourglass className="h-5 w-5" /><span>Getting started…</span></> : <><Rocket className="h-5 w-5" /><span>{`Let's Begin (${participantCount} ready)`}</span></>}
              </Button>
            </div>
          </div>
        </div>

        <style>{`
          @keyframes fadeIn { from{opacity:0;transform:scale(0.8)} to{opacity:1;transform:scale(1)} }
          @keyframes slideIn { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
          @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
          @keyframes bounce { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-8px)} }
        `}</style>
      </div>
    )
  }

  // ── QUIZ SCREEN ──────────────────────────────────────────────
  if (phase === 'quiz') {
    const choices = currentQ?.choices || []

    return (
      <div className="flex min-h-screen flex-col bg-background font-[Inter,'Segoe_UI',sans-serif] text-foreground">
        {/* Top bar */}
        <div className="flex items-center gap-5 border-b bg-card px-6 py-4">
          <Button
            variant="outline"
            onClick={handleBack}
            className="gap-2 rounded-xl px-3.5 py-2 text-[0.9rem] font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            My Dashboard
          </Button>

          <div className="flex-1">
            <div className="text-[1.05rem] font-extrabold text-foreground">
              {gameInfo?.quiz_title || 'Class Quiz'}
            </div>
            <div className="text-[0.8rem] font-medium text-muted-foreground">
              Question {currentQIndex + 1} of {totalQ} • {participantCount} playing
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-primary bg-accent px-4 py-2.5 text-[0.9rem] font-bold text-primary">
            <ClipboardList className="h-[18px] w-[18px]" />
            <span>{answerCount} of {participantCount} have answered</span>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[1000px] flex-1 flex-col gap-7 p-7">
          {/* Question card */}
          <Card className="rounded-3xl px-10 py-9 text-center shadow-lg">
            <div className="mb-3.5 text-[0.85rem] font-bold uppercase tracking-[0.07em] text-muted-foreground">
              Question {currentQIndex + 1} of {totalQ}
            </div>
            <h2 className="m-0 text-[1.8rem] font-extrabold leading-snug text-foreground">
              {currentQ?.body || 'Bringing up the question…'}
            </h2>
          </Card>

          {/* Answer stats or waiting message */}
          {isRevealed ? (
            <Card className="rounded-3xl px-8 py-7 shadow-lg">
              <div className="mb-6 text-center text-[0.85rem] font-extrabold uppercase tracking-[0.07em] text-muted-foreground">
                How the Class Answered
              </div>
              <div className="flex h-[220px] items-end gap-[18px]">
                {choices.map((choice, i) => (
                  <AnswerBar
                    key={i}
                    choice={choice}
                    count={answerDist[i] || 0}
                    total={Math.max(answerCount, 1)}
                    isCorrect={choice.is_correct}
                    label={CHOICE_LABELS[i]}
                    color={CHOICE_COLORS[i]}
                  />
                ))}
              </div>
            </Card>
          ) : (
            <Card className="rounded-3xl p-8 text-center">
              <div className="mb-4"><Hourglass className="mx-auto h-[52px] w-[52px] text-primary" /></div>
              <div className="mb-5 text-[1.05rem] font-semibold text-muted-foreground">
                Waiting for your class to choose… take your time, everyone.
              </div>
              <Progress value={participantCount > 0 ? (answerCount / participantCount) * 100 : 0} className="mx-auto mt-5 h-2 max-w-md" />
              <div className="mt-3 text-[0.9rem] font-semibold text-muted-foreground">
                {answerCount} of {participantCount} answers in
              </div>
            </Card>
          )}

          {/* Choice labels */}
          <div className="grid grid-cols-2 gap-4">
            {choices.map((choice, i) => (
              <div
                key={i}
                className="flex items-center gap-3.5 rounded-[18px] border-2 p-4 px-5 transition-all"
                style={{
                  background: `${CHOICE_COLORS[i]}20`,
                  borderColor: `${CHOICE_COLORS[i]}55`,
                  opacity: isRevealed && !choice.is_correct ? 0.4 : 1,
                }}
              >
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-[0.95rem] font-black text-white"
                  style={{ background: CHOICE_COLORS[i] }}
                >
                  {CHOICE_LABELS[i]}
                </span>
                <span className="text-[0.95rem] font-semibold text-foreground">{choice.text}</span>
                {isRevealed && choice.is_correct && (
                  <span className="ml-auto font-black" style={{ color: CHOICE_COLORS[i] }}><CircleCheck className="h-5 w-5" /></span>
                )}
              </div>
            ))}
          </div>

          {/* Control buttons */}
          <div className="mt-2 flex justify-center gap-4">
            {!isRevealed && (
              <Button
                id="reveal-btn"
                onClick={handleReveal}
                disabled={actionLoading}
                className="h-14 gap-2.5 rounded-2xl px-9 text-base font-black shadow-[0_8px_20px_rgba(181,84,44,0.25)] transition-transform hover:scale-105 active:scale-95"
              >
                <Eye className="h-5 w-5" />
                <span>Show the Answer</span>
              </Button>
            )}
            {isRevealed && (
              <Button
                id="next-question-btn"
                onClick={handleNext}
                disabled={actionLoading}
                className="h-14 gap-2.5 rounded-2xl px-9 text-base font-black shadow-[0_8px_20px_rgba(181,84,44,0.25)] transition-transform hover:scale-105 active:scale-95"
              >
                {currentQIndex + 1 >= totalQ ? <><Trophy className="h-5 w-5" /><span>Celebrate Results</span></> : <><ArrowRight className="h-5 w-5" /><span>On to the Next Question</span></>}
              </Button>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── RESULTS SCREEN ───────────────────────────────────────────
  if (phase === 'result') {
    const leaderboard = results?.leaderboard || []
    const totalQs = results?.question_count || totalQ

    return (
      <div className="min-h-screen bg-background px-6 py-10 font-[Inter,'Segoe_UI',sans-serif] text-foreground">
        <div className="mx-auto max-w-[640px]">
          <div className="mb-8 text-center">
            <div className="mb-3"><Trophy className="mx-auto h-12 w-12 text-primary" /></div>
            <h1 className="mb-1.5 text-[2rem] font-extrabold">
              That&apos;s a Wrap - Well Done, Class!
            </h1>
            <div className="text-muted-foreground">
              {gameInfo?.quiz_title || 'Class Quiz'} • {leaderboard.length} took part
            </div>
          </div>

          <Card className="overflow-hidden rounded-[20px] p-0 shadow-lg">
            <div className="border-b px-6 py-4 text-[0.8rem] font-bold uppercase tracking-[0.05em] text-muted-foreground">
              FINAL CELEBRATION BOARD
            </div>
            {leaderboard.length === 0 && (
              <div className="p-6 text-center text-muted-foreground">
                No one joined this game.
              </div>
            )}
            {leaderboard.map((p, i) => (
              <div
                key={p.participant_id}
                className={cn('flex items-center gap-4 border-b px-6 py-4 last:border-b-0', i === 0 && 'bg-accent')}
              >
                <div className="grid h-[38px] w-[38px] place-items-center rounded-[10px] border text-[0.95rem] font-black">
                  {i < 3 ? <Medal className={cn('h-5 w-5', i === 0 && 'text-primary')} /> : i + 1}
                </div>
                <div className="flex-1 text-base font-bold">
                  {p.nickname}
                </div>
                <div className="text-[1.1rem] font-extrabold text-[hsl(var(--success))]">
                  {p.total_score.toLocaleString()}
                </div>
                <div className="w-11 text-right text-[0.82rem] text-muted-foreground">
                  {p.correct_count}/{totalQs}
                </div>
              </div>
            ))}
          </Card>

          <div className="mt-7 text-center">
            <Button
              variant="outline"
              onClick={() => navigate('/teacher')}
              className="h-12 gap-2 rounded-xl px-7 text-[0.95rem] font-bold"
            >
              <ArrowLeft className="h-4 w-4" />
              Return to Dashboard
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="grid min-h-screen place-items-center bg-[#0a0a1a] font-[Inter,sans-serif] text-white">
      Getting your game ready…
    </div>
  )
}
