import { cn } from '../lib/utils'
import { Button } from './ui/button'
import { Check } from 'lucide-react'

export default function QuizCard({
  question,
  options,
  onAnswer,
  answered,
  selectedAnswer,
  correctAnswer,
}) {
  function optionClass(opt) {
    const base = 'min-h-[52px] w-full justify-start whitespace-normal rounded-md border-2 px-4 py-3 text-left text-base font-normal'
    if (!answered) return cn(base, 'border-border bg-muted text-foreground hover:border-primary hover:bg-accent')
    if (opt === correctAnswer) {
      return cn(base, 'border-green-400 bg-green-950 text-green-300 dark:border-green-400')
    }
    if (opt === selectedAnswer && opt !== correctAnswer) {
      return cn(base, 'border-primary bg-accent text-foreground')
    }
    return cn(base, 'border-border bg-muted text-foreground opacity-50')
  }

  return (
    <div className="px-1">
      <p className="mb-5 text-[1.1rem] font-semibold leading-relaxed text-foreground">
        {question}
      </p>
      <div className="grid gap-2.5">
        {options.map(opt => (
          <Button
            key={opt}
            className={optionClass(opt)}
            disabled={answered}
            onClick={() => !answered && onAnswer(opt)}
          >
            {answered && opt === correctAnswer && <Check className="mr-1 h-4 w-4 shrink-0" />}
            <span>{opt}</span>
          </Button>
        ))}
      </div>
    </div>
  )
}
