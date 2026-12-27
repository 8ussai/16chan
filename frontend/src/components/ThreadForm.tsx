import { useState, type SubmitEvent } from 'react'
import { ApiError, createThread, type ImagePosition, type Thread } from '../api/client.ts'
import { errorMessage } from '../api/errorMessage.ts'
import { useSubmit } from '../api/useSubmit.ts'
import { usePictures } from '../image/usePictures.ts'
import { BODY_LIMIT, checkText, textLength, THREAD_IMAGES, TITLE_LIMIT } from '../text/validate.ts'
import { Button } from './Button.tsx'
import { PictureField } from './PictureField.tsx'
import { PositionPicker } from './PositionPicker.tsx'
import { TextField } from './TextField.tsx'

type ThreadFormProps = {
  slug: string
  onCreated: (thread: Thread) => void
}

export function ThreadForm({ slug, onCreated }: ThreadFormProps) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [problems, setProblems] = useState<{ title?: string; body?: string }>({})
  const pictures = usePictures(THREAD_IMAGES)
  const [position, setPosition] = useState<ImagePosition>('top')
  const { sending, error, submit } = useSubmit()

  const hasPictures = pictures.pictures.length > 0
  const hasText = textLength(body) > 0

  // The server can say which field is wrong. Other errors are shown above the button.
  const serverField = error instanceof ApiError ? error.field : undefined
  const titleError = problems.title ?? (serverField === 'title' ? errorMessage(error) : undefined)
  const bodyError = problems.body ?? (serverField === 'body' ? errorMessage(error) : undefined)

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault()
    const found = { title: checkText(title, TITLE_LIMIT), body: hasText || !hasPictures ? checkText(body, BODY_LIMIT) : undefined }
    setProblems(found)
    if (found.title || found.body) return

    submit(async () => {
      const thread = await pictures.publish(hasText ? position : undefined, (images) =>
        createThread(slug, title.trim(), body.trim(), images),
      )
      onCreated(thread)
    })
  }

  return (
    <form className="post-form" aria-label="موضوع جديد" onSubmit={handleSubmit} noValidate>
      <TextField label="العنوان" value={title} onChange={setTitle} limit={TITLE_LIMIT} error={titleError} disabled={sending} />
      <TextField
        label="النص"
        value={body}
        onChange={setBody}
        limit={BODY_LIMIT}
        error={bodyError}
        disabled={sending}
        multiline
      />
      <PictureField pictures={pictures} limit={THREAD_IMAGES} disabled={sending} />
      {hasPictures && hasText && <PositionPicker value={position} onChange={setPosition} disabled={sending} />}
      {error !== null && !titleError && !bodyError && (
        <p className="field-error" role="alert">
          {errorMessage(error)}
        </p>
      )}
      <Button type="submit" disabled={sending || !pictures.ready}>
        {sending ? 'جارٍ الفحص والنشر…' : 'انشر الموضوع'}
      </Button>
    </form>
  )
}
