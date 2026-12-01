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
import { submitLiveAnswer, getLiveGameResults, getLiveGameState } from '../../api/client'
import { useLiveQuizSocket } from '../../hooks/useLiveQuizSocket'
import { useAuth } from '../../context/AuthContext'
import TtsButton from '../../components/TtsButton'
import { completeLiveParticipantGame, linkLiveParticipantStudent } from '../../api/client'
import KickedScreen from '../../features/liveQuizPlay/KickedScreen'
import LobbyScreen from '../../features/liveQuizPlay/LobbyScreen'
import QuizScreen from '../../features/liveQuizPlay/QuizScreen'
import ResultsScreen from '../../features/liveQuizPlay/ResultsScreen'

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
    return <KickedScreen onHome={() => navigate('/login')} />
  }

  // ── LOBBY SCREEN ─────────────────────────────────────────────
  if (phase === 'lobby') {
    return <LobbyScreen participant={participant} connected={connected} onHome={() => navigate('/login')} />
  }

  // ── QUIZ SCREEN ──────────────────────────────────────────────
  if (phase === 'quiz') {
    return (
      <QuizScreen
        gameInfo={gameInfo}
        currentQIndex={currentQIndex}
        participant={participant}
        totalScore={totalScore}
        timeLeft={timeLeft}
        answered={answered}
        myAnswer={myAnswer}
        myScore={myScore}
        answerRevealed={answerRevealed}
        onAnswer={handleAnswer}
        onHome={() => navigate('/login')}
      />
    )
  }

  // ── RESULTS SCREEN ───────────────────────────────────────────
  if (phase === 'result') {
    return (
      <ResultsScreen
        results={results}
        participant={participant}
        gameInfo={gameInfo}
        totalScore={totalScore}
        onHome={() => navigate('/login')}
      />
    )
  }

  return null
}
