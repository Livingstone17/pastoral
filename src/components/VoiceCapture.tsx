import { useEffect, useRef, useState, type FormEvent } from "react"
import { useStore } from "../store"
import type { Contact, EventType, FollowUp, NoteType } from "../types"
import { fromDatetimeLocal, toDatetimeLocal } from "../utils"
import Sheet from "./Sheet"

type Destination = "note" | "follow-up" | "event"

interface LabeledValue<T> {
  id: T
  label: string
}

interface RecognitionAlternative {
  transcript: string
}

interface RecognitionResult {
  isFinal: boolean
  0: RecognitionAlternative
}

interface RecognitionResults {
  length: number
  [index: number]: RecognitionResult
}

interface RecognitionResultEvent extends Event {
  resultIndex: number
  results: RecognitionResults
}

interface RecognitionErrorEvent extends Event {
  error: string
}

interface SpeechRecognizer {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: RecognitionResultEvent) => void) | null
  onerror: ((event: RecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

interface SpeechWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognizer
  webkitSpeechRecognition?: new () => SpeechRecognizer
}

const DESTINATIONS: LabeledValue<Destination>[] = [
  { id: "note", label: "Note" },
  { id: "follow-up", label: "Follow-up" },
  { id: "event", label: "Event" },
]

const EVENT_TYPES: LabeledValue<EventType>[] = [
  { id: "meeting", label: "Meeting" },
  { id: "service", label: "Service" },
  { id: "wedding", label: "Wedding" },
  { id: "funeral", label: "Funeral" },
  { id: "hospital_visit", label: "Hospital Visit" },
  { id: "counseling", label: "Counseling" },
  { id: "speaking", label: "Speaking" },
]

const NOTE_TYPES: LabeledValue<NoteType>[] = [
  { id: "personal", label: "Personal" },
  { id: "sermon_prep", label: "Sermon Prep" },
  { id: "counseling", label: "Counseling" },
  { id: "study", label: "Study" },
]

function localDateTime(hoursFromNow: number): string {
  return toDatetimeLocal(
    new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString(),
  )
}

function titleFromTranscript(text: string): string {
  const firstLine =
    text
      .trim()
      .split(/[.!?\n]/, 1)[0]
      ?.trim() ?? ""
  return firstLine.length > 72
    ? `${firstLine.slice(0, 69).trimEnd()}...`
    : firstLine
}

export default function VoiceCapture() {
  const { contacts, events, addNote, addFollowUp, addEvent } = useStore()
  const [open, setOpen] = useState(false)
  const [destination, setDestination] = useState<Destination>("note")
  const [transcript, setTranscript] = useState("")
  const [interimTranscript, setInterimTranscript] = useState("")
  const [title, setTitle] = useState("")
  const [listening, setListening] = useState(false)
  const [captureError, setCaptureError] = useState("")
  const [relatedContactId, setRelatedContactId] = useState("")
  const [relatedEventId, setRelatedEventId] = useState("")
  const [noteType, setNoteType] = useState<NoteType>("personal")
  const [privateNote, setPrivateNote] = useState(true)
  const [dueAt, setDueAt] = useState(() => localDateTime(1))
  const [reminderLeadMinutes, setReminderLeadMinutes] = useState("0")
  const [eventType, setEventType] = useState<EventType>("meeting")
  const [eventStartAt, setEventStartAt] = useState(() => localDateTime(1))
  const [location, setLocation] = useState("")
  const recognizerRef = useRef<SpeechRecognizer | null>(null)
  const titleEditedRef = useRef(false)
  const transcriptRef = useRef("")

  const speechWindow = window as SpeechWindow
  const RecognitionConstructor =
    speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
  const dictationSupported = !!RecognitionConstructor

  useEffect(() => {
    if (!open) return
    setDestination("note")
    setTranscript("")
    setInterimTranscript("")
    setTitle("")
    titleEditedRef.current = false
    transcriptRef.current = ""
    setListening(false)
    setCaptureError("")
    setRelatedContactId("")
    setRelatedEventId("")
    setNoteType("personal")
    setPrivateNote(true)
    setDueAt(localDateTime(1))
    setReminderLeadMinutes("0")
    setEventType("meeting")
    setEventStartAt(localDateTime(1))
    setLocation("")

    return () => {
      recognizerRef.current?.abort()
      recognizerRef.current = null
    }
  }, [open])

  function startDictation() {
    if (!RecognitionConstructor) {
      setCaptureError(
        "Live dictation is not supported in this browser. You can type here or use your keyboard microphone.",
      )
      return
    }

    setCaptureError("")
    try {
      const recognizer = new RecognitionConstructor()
      recognizer.lang = navigator.language || "en-US"
      recognizer.continuous = true
      recognizer.interimResults = true
      recognizer.onresult = (event) => {
        let finalText = ""
        let interimText = ""
        for (
          let index = event.resultIndex;
          index < event.results.length;
          index += 1
        ) {
          const result = event.results[index]
          if (result.isFinal) finalText += `${result[0].transcript} `
          else interimText += result[0].transcript
        }

        if (finalText) {
          const next =
            `${transcriptRef.current.trimEnd()} ${finalText.trim()}`.trim()
          transcriptRef.current = next
          setTranscript(next)
          if (!titleEditedRef.current) setTitle(titleFromTranscript(next))
        }
        setInterimTranscript(interimText)
      }
      recognizer.onerror = (event) => {
        setListening(false)
        setInterimTranscript("")
        setCaptureError(
          event.error === "not-allowed"
            ? "Microphone access was denied. Allow microphone access in your browser settings to dictate."
            : "Dictation stopped. You can retry or edit the transcript.",
        )
      }
      recognizer.onend = () => {
        setListening(false)
        setInterimTranscript("")
        if (recognizerRef.current === recognizer) recognizerRef.current = null
      }
      recognizerRef.current = recognizer
      recognizer.start()
      setListening(true)
    } catch (error) {
      console.error("Unable to start voice dictation:", error)
      setListening(false)
      setCaptureError(
        "Could not start dictation. Check microphone permission and try again.",
      )
    }
  }

  function stopDictation() {
    recognizerRef.current?.stop()
    setListening(false)
    setInterimTranscript("")
  }

  function handleTranscriptChange(value: string) {
    transcriptRef.current = value
    setTranscript(value)
    if (!titleEditedRef.current) setTitle(titleFromTranscript(value))
  }

  function handleTitleChange(value: string) {
    titleEditedRef.current = true
    setTitle(value)
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = transcript.trim()
    const itemTitle = title.trim() || titleFromTranscript(body)
    if (!body || !itemTitle) return

    if (destination === "note") {
      addNote({
        title: itemTitle,
        body,
        type: noteType,
        scriptureRefs: [],
        tags: [],
        isPrivate: noteType === "counseling" || privateNote,
        linkedContactId: relatedContactId || undefined,
      })
    } else if (destination === "follow-up") {
      if (!relatedContactId) {
        setCaptureError("Choose a contact before saving this follow-up.")
        return
      }
      const followUp: Omit<FollowUp, "id" | "createdAt"> = {
        title: itemTitle,
        notes: body,
        contactId: relatedContactId,
        eventId: relatedEventId || undefined,
        dueAt: fromDatetimeLocal(dueAt),
        reminderLeadMinutes:
          reminderLeadMinutes === "" ? null : Number(reminderLeadMinutes),
        status: "open",
      }
      addFollowUp(followUp)
    } else {
      const startTime = fromDatetimeLocal(eventStartAt)
      const endTime = new Date(
        new Date(startTime).getTime() + 60 * 60 * 1000,
      ).toISOString()
      addEvent({
        title: itemTitle,
        type: eventType,
        startTime,
        endTime,
        location: location.trim() || undefined,
        notes: body,
        linkedContactId: relatedContactId || undefined,
      })
    }

    stopDictation()
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open voice capture"
        title="Voice capture"
        className="fixed bottom-24 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-bark text-white shadow-xl transition-transform active:scale-95"
      >
        <svg
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="9" y="2" width="6" height="12" rx="3" />
          <path d="M5 10v2a7 7 0 0014 0v-2M12 19v3m-4 0h8" />
        </svg>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Voice Capture">
        <div className="flex flex-col gap-5">
          <p className="rounded-xl bg-sand/50 px-3.5 py-3 text-xs leading-relaxed text-muted-ink">
            Dictation is provided by your browser and may be processed by its
            speech service. Review the transcript before saving, especially for
            sensitive pastoral details.
          </p>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={listening ? stopDictation : startDictation}
              disabled={!dictationSupported}
              className={`flex h-12 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                listening ? "bg-red-700" : "bg-bark"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full bg-white ${
                  listening ? "animate-pulse" : ""
                }`}
              />
              {listening ? "Stop dictation" : "Start dictation"}
            </button>
            <p className="text-xs text-muted-ink">
              {listening
                ? "Listening… speak naturally."
                : dictationSupported
                  ? "Tap to speak, then review the text below."
                  : "Live dictation is unavailable. Type here or use your keyboard microphone."}
            </p>
          </div>

          {captureError && (
            <p role="alert" className="text-sm text-red-700">
              {captureError}
            </p>
          )}

          <div>
            <label
              htmlFor="voice-transcript"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
            >
              Transcript
            </label>
            <textarea
              id="voice-transcript"
              rows={5}
              value={transcript}
              onChange={(event) => handleTranscriptChange(event.target.value)}
              placeholder="Your words will appear here. You can also type or edit the transcript."
              className="w-full resize-y rounded-xl border border-warm-border bg-white px-4 py-3 text-sm leading-relaxed text-ink placeholder:text-muted-ink/50 focus:outline-none focus:ring-2 focus:ring-bark/20"
            />
            {interimTranscript && (
              <p aria-live="polite" className="mt-1.5 text-xs text-muted-ink">
                {interimTranscript}
              </p>
            )}
          </div>

          <form onSubmit={handleSave} className="flex flex-col gap-4">
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-ink">
                Save as
              </p>
              <div className="flex gap-2">
                {DESTINATIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setDestination(item.id)
                      setCaptureError("")
                    }}
                    className={`flex-1 rounded-full border px-3 py-2 text-xs font-medium ${
                      destination === item.id
                        ? "border-bark bg-bark text-white"
                        : "border-warm-border bg-white text-muted-ink"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="voice-title"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
              >
                Title
              </label>
              <input
                id="voice-title"
                required
                value={title}
                onChange={(event) => handleTitleChange(event.target.value)}
                placeholder="A short title for this capture"
                className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink placeholder:text-muted-ink/50 focus:outline-none focus:ring-2 focus:ring-bark/20"
              />
            </div>

            {destination === "note" && (
              <>
                <div>
                  <label
                    htmlFor="voice-note-type"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
                  >
                    Note type
                  </label>
                  <select
                    id="voice-note-type"
                    value={noteType}
                    onChange={(event) =>
                      setNoteType(event.target.value as NoteType)
                    }
                    className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
                  >
                    {NOTE_TYPES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={privateNote || noteType === "counseling"}
                    disabled={noteType === "counseling"}
                    onChange={(event) => setPrivateNote(event.target.checked)}
                    className="accent-[#5B3E2B]"
                  />
                  Mark note private
                </label>
                <ContactSelect
                  contacts={contacts}
                  value={relatedContactId}
                  onChange={setRelatedContactId}
                  required={false}
                />
              </>
            )}

            {destination === "follow-up" && (
              <>
                <ContactSelect
                  contacts={contacts}
                  value={relatedContactId}
                  onChange={setRelatedContactId}
                  required
                />
                <div>
                  <label
                    htmlFor="voice-follow-up-event"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
                  >
                    Related event{" "}
                    <span className="font-normal normal-case">(optional)</span>
                  </label>
                  <select
                    id="voice-follow-up-event"
                    value={relatedEventId}
                    onChange={(event) => setRelatedEventId(event.target.value)}
                    className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
                  >
                    <option value="">No related event</option>
                    {events.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="voice-follow-up-due"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
                  >
                    Due date and time
                  </label>
                  <input
                    id="voice-follow-up-due"
                    type="datetime-local"
                    required
                    value={dueAt}
                    onChange={(event) => setDueAt(event.target.value)}
                    className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="voice-follow-up-reminder"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
                  >
                    Reminder
                  </label>
                  <select
                    id="voice-follow-up-reminder"
                    value={reminderLeadMinutes}
                    onChange={(event) =>
                      setReminderLeadMinutes(event.target.value)
                    }
                    className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
                  >
                    <option value="0">At due time</option>
                    <option value="15">15 minutes before</option>
                    <option value="60">1 hour before</option>
                    <option value="1440">1 day before</option>
                    <option value="">No reminder</option>
                  </select>
                </div>
              </>
            )}

            {destination === "event" && (
              <>
                <div>
                  <label
                    htmlFor="voice-event-type"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
                  >
                    Event type
                  </label>
                  <select
                    id="voice-event-type"
                    value={eventType}
                    onChange={(event) =>
                      setEventType(event.target.value as EventType)
                    }
                    className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
                  >
                    {EVENT_TYPES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="voice-event-start"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
                  >
                    Starts
                  </label>
                  <input
                    id="voice-event-start"
                    type="datetime-local"
                    required
                    value={eventStartAt}
                    onChange={(event) => setEventStartAt(event.target.value)}
                    className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="voice-event-location"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
                  >
                    Location{" "}
                    <span className="font-normal normal-case">(optional)</span>
                  </label>
                  <input
                    id="voice-event-location"
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                    className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
                  />
                </div>
                <ContactSelect
                  contacts={contacts}
                  value={relatedContactId}
                  onChange={setRelatedContactId}
                  required={false}
                />
              </>
            )}

            <button
              type="submit"
              disabled={
                !transcript.trim() ||
                !title.trim() ||
                (destination === "follow-up" && contacts.length === 0)
              }
              className="mt-1 w-full rounded-xl bg-bark py-3.5 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Save {DESTINATIONS.find((item) => item.id === destination)?.label}
            </button>
          </form>
        </div>
      </Sheet>
    </>
  )
}

function ContactSelect({
  contacts,
  value,
  onChange,
  required,
}: {
  contacts: Contact[]
  value: string
  onChange: (value: string) => void
  required: boolean
}) {
  return (
    <div>
      <label
        htmlFor="voice-related-contact"
        className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
      >
        Contact{" "}
        {required ? (
          ""
        ) : (
          <span className="font-normal normal-case">(optional)</span>
        )}
      </label>
      <select
        id="voice-related-contact"
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
      >
        <option value="">
          {required ? "Choose a contact" : "No contact linked"}
        </option>
        {contacts.map((contact) => (
          <option key={contact.id} value={contact.id}>
            {contact.name}
          </option>
        ))}
      </select>
      {required && contacts.length === 0 && (
        <p className="mt-1.5 text-xs text-muted-ink">
          Add a contact first to create a linked follow-up.
        </p>
      )}
    </div>
  )
}
