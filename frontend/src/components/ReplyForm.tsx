import { useState, type SubmitEvent } from 'react'
import { createReply, type Reply } from '../api/client.ts'
import { errorMessage } from '../api/errorMessage.ts'
import { useSubmit } from '../api/useSubmit.ts'
import { BODY_LIMIT, checkText } from '../text/validate.ts'
import { Button } from './Button.tsx'
import { TextField } from './TextField.tsx'

type ReplyFormProps = {
  threadId: number
  onCreated: (reply: Reply) => void
}

export function ReplyForm({ threadId, onCreated }: ReplyFormProps) {
  const [body, setBody] = useState('')
  const [problem, setProblem] = useState<string>()
  const { sending, error, submit } = useSubmit()

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault()
    const found = checkText(body, BODY_LIMIT)
    setProblem(found)
    if (found) return

    submit(async () => {
      const reply = await createReply(threadId, body.trim())
      setBody('')
      onCreated(reply)
    })
  }

  return (
    <form className="post-form" aria-label="رد جديد" onSubmit={handleSubmit} noValidate>
      <TextField
        label="اكتب ردًا"
        value={body}
        onChange={setBody}
        limit={BODY_LIMIT}
        error={problem ?? (error !== null ? errorMessage(error) : undefined)}
        disabled={sending}
        multiline
      />
      <Button type="submit" disabled={sending}>
        {sending ? 'جارٍ الفحص والنشر…' : 'انشر الرد'}
      </Button>
    </form>
  )
}
