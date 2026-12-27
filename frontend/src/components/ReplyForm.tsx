import { useState, type SubmitEvent } from 'react'
import { createReply, type ImagePosition, type Reply } from '../api/client.ts'
import { errorMessage } from '../api/errorMessage.ts'
import { useSubmit } from '../api/useSubmit.ts'
import { usePictures } from '../image/usePictures.ts'
import { BODY_LIMIT, checkText, REPLY_IMAGES, textLength } from '../text/validate.ts'
import { Button } from './Button.tsx'
import { PictureField } from './PictureField.tsx'
import { PositionPicker } from './PositionPicker.tsx'
import { TextField } from './TextField.tsx'

type ReplyFormProps = {
  threadId: number
  onCreated: (reply: Reply) => void
}

export function ReplyForm({ threadId, onCreated }: ReplyFormProps) {
  const [body, setBody] = useState('')
  const [problem, setProblem] = useState<string>()
  const pictures = usePictures(REPLY_IMAGES)
  const [position, setPosition] = useState<ImagePosition>('top')
  const { sending, error, submit } = useSubmit()

  const hasPictures = pictures.pictures.length > 0
  const hasText = textLength(body) > 0

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault()
    const found = hasText || !hasPictures ? checkText(body, BODY_LIMIT) : undefined
    setProblem(found)
    if (found) return

    submit(async () => {
      const reply = await pictures.publish(hasText ? position : undefined, (images) =>
        createReply(threadId, body.trim(), images),
      )
      setBody('')
      setPosition('top')
      pictures.clear()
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
      <PictureField pictures={pictures} limit={REPLY_IMAGES} disabled={sending} />
      {hasPictures && hasText && <PositionPicker value={position} onChange={setPosition} disabled={sending} />}
      <Button type="submit" disabled={sending || !pictures.ready}>
        {sending ? 'جارٍ الفحص والنشر…' : 'انشر الرد'}
      </Button>
    </form>
  )
}
