/**
 * LiveQuizHost.jsx — Teacher game control screen.
 *
 * Owns game state, WebSocket updates and host actions; each phase renders
 * through a feature component under features/liveQuizHost/.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  getLiveGameState,
  getLiveGameResults,
  nextLiveQuestion,
  revealLiveAnswer,
  endLiveGame,
  kickLiveParticipant,
} from '../../api/client'
import { useLiveQuizSocket } from '../../hooks/useLiveQuizSocket'
import HostLobby from '../../features/liveQuizHost/HostLobby'
import HostQuiz from '../../features/liveQuizHost/HostQuiz'
import HostResults from '../../features/liveQuizHost/HostResults'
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
      <HostLobby
        gameInfo={gameInfo}
        totalQ={totalQ}
        participantCount={participantCount}
        participants={participants}
        connected={connected}
        joinUrl={joinUrl}
        joinCode={joinCode}
        actionLoading={actionLoading}
        onDashboard={() => navigate('/teacher')}
        onKick={handleKick}
        onStart={handleNext}
      />
    )
  }

  // ── QUIZ SCREEN ──────────────────────────────────────────────
  if (phase === 'quiz') {
    return (
      <HostQuiz
        gameInfo={gameInfo}
        totalQ={totalQ}
        currentQIndex={currentQIndex}
        participantCount={participantCount}
        answerCount={answerCount}
        answerDist={answerDist}
        isRevealed={isRevealed}
        actionLoading={actionLoading}
        onBack={handleBack}
        onReveal={handleReveal}
        onNext={handleNext}
      />    )
  }

  // ── RESULTS SCREEN ───────────────────────────────────────────
  if (phase === 'result') {
    return (
      <HostResults
        results={results}
        gameInfo={gameInfo}
        totalQ={totalQ}
        onDashboard={() => navigate('/teacher')}
      />
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--surface-inverse)', display: 'grid', placeItems: 'center', color: 'var(--text-inverse)', fontFamily: 'var(--font-sans)' }}>
      Getting your game ready…
    </div>
  )
}

