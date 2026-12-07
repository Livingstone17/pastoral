import { useEffect, useState, type FormEvent } from "react"
import { useStore } from "../store"
import type { FollowUp } from "../types"
import { fromDatetimeLocal, toDatetimeLocal } from "../utils"
import Sheet from "./Sheet"

interface Props {
  onBack?: () => void
}

type Filter = "open" | "completed"

interface FollowUpForm {
  title: string
  contactId: string
  eventId: string
  dueAt: string
  reminderLeadMinutes: string
  notes: string
}

function createForm(followUp?: FollowUp): FollowUpForm {
  return {
    title: followUp?.title ?? "",
    contactId: followUp?.contactId ?? "",
    eventId: followUp?.eventId ?? "",
    dueAt: toDatetimeLocal(
      followUp?.dueAt ?? new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    ),
    reminderLeadMinutes:
      followUp?.reminderLeadMinutes === null
        ? ""
        : String(followUp?.reminderLeadMinutes ?? 0),
    notes: followUp?.notes ?? "",
  }
}

function formatDueDate(dueAt: string): string {
  const date = new Date(dueAt)
  const now = new Date()
  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime()
  const dueDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime()
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  ).getTime()
  const dateLabel =
    dueDay === today
      ? "Today"
      : dueDay === tomorrow
        ? "Tomorrow"
        : date.toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
          })
  const timeLabel = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  })
  if (date.getTime() < now.getTime())
    return `Overdue · ${dateLabel} at ${timeLabel}`
  return `${dateLabel} · ${timeLabel}`
}

export default function FollowUps({ onBack }: Props) {
  const {
    followUps,
    contacts,
    events,
    addFollowUp,
    updateFollowUp,
    deleteFollowUp,
  } = useStore()
  const [filter, setFilter] = useState<Filter>("open")
  const [editing, setEditing] = useState<FollowUp | undefined>()
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<FollowUpForm>(() => createForm())

  useEffect(() => {
    if (formOpen) setForm(createForm(editing))
  }, [formOpen, editing])

  const visibleFollowUps = followUps
    .filter((followUp) => followUp.status === filter)
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())

  function openNew() {
    setEditing(undefined)
    setForm(createForm())
    setFormOpen(true)
  }

  function openEdit(followUp: FollowUp) {
    setEditing(followUp)
    setForm(createForm(followUp))
    setFormOpen(true)
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.title.trim() || !form.contactId || !form.dueAt) return

    const dueAt = fromDatetimeLocal(form.dueAt)
    const reminderLeadMinutes =
      form.reminderLeadMinutes === "" ? null : Number(form.reminderLeadMinutes)
    const changes = {
      title: form.title.trim(),
      notes: form.notes.trim() || undefined,
      contactId: form.contactId,
      eventId: form.eventId || undefined,
      dueAt,
      reminderLeadMinutes,
      status: editing?.status ?? "open",
      completedAt: editing?.completedAt,
      reminderSentFor: editing?.reminderSentFor,
    } satisfies Omit<FollowUp, "id" | "createdAt">

    if (editing) updateFollowUp({ ...editing, ...changes })
    else addFollowUp(changes)
    setFormOpen(false)
    setEditing(undefined)
  }

  function toggleCompleted(followUp: FollowUp) {
    const completed = followUp.status === "open"
    updateFollowUp({
      ...followUp,
      status: completed ? "completed" : "open",
      completedAt: completed ? new Date().toISOString() : undefined,
    })
  }

  function snooze(followUp: FollowUp) {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    const dueAt = tomorrow.toISOString()
    updateFollowUp({
      ...followUp,
      dueAt,
      reminderLeadMinutes: followUp.reminderLeadMinutes === null ? null : 0,
    })
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-parchment">
      <div className="safe-top shrink-0 px-5 pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                onClick={onBack}
                aria-label="Back"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-warm-border bg-white text-bark shadow-sm"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="15,18 9,12 15,6" />
                </svg>
              </button>
            )}
            <div>
              <h1 className="font-serif text-2xl font-semibold text-ink">
                Follow-ups
              </h1>
              <p className="mt-0.5 text-xs text-muted-ink">
                Keep pastoral care moving forward
              </p>
            </div>
          </div>
          <button
            onClick={openNew}
            aria-label="Add follow-up"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-bark text-white shadow-sm"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
        </div>
        <div className="mt-4 flex gap-2">
          {(["open", "completed"] as const).map((id) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                filter === id
                  ? "border-bark bg-bark text-white"
                  : "border-warm-border bg-white text-muted-ink"
              }`}
            >
              {id === "open" ? "Open" : "Completed"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-6">
        {visibleFollowUps.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-warm-border bg-white px-5 py-8 text-center">
            <p className="font-serif text-base font-semibold text-ink">
              {filter === "open"
                ? "You’re all caught up"
                : "No completed follow-ups yet"}
            </p>
            <p className="mt-1 text-sm text-muted-ink">
              {filter === "open"
                ? "Add a reminder to make your next pastoral touchpoint."
                : "Completed items will be kept here."}
            </p>
            {filter === "open" && (
              <button
                onClick={openNew}
                className="mt-4 text-sm font-medium text-bark-light"
              >
                Add a follow-up
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {visibleFollowUps.map((followUp) => {
              const contact = contacts.find(
                (item) => item.id === followUp.contactId,
              )
              const event = events.find((item) => item.id === followUp.eventId)
              return (
                <article
                  key={followUp.id}
                  className="rounded-2xl border border-warm-border bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => toggleCompleted(followUp)}
                      aria-label={
                        followUp.status === "open"
                          ? "Mark completed"
                          : "Reopen follow-up"
                      }
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        followUp.status === "completed"
                          ? "border-bark bg-bark text-white"
                          : "border-warm-border text-transparent"
                      }`}
                    >
                      {followUp.status === "completed" && (
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <h2
                        className={`text-sm font-semibold text-ink ${
                          followUp.status === "completed"
                            ? "line-through opacity-60"
                            : ""
                        }`}
                      >
                        {followUp.title}
                      </h2>
                      <p className="mt-1 text-xs font-medium text-bark-light">
                        {contact?.name ?? "Contact unavailable"}
                      </p>
                      <p
                        className={`mt-1 text-xs ${
                          followUp.status === "open" &&
                          new Date(followUp.dueAt).getTime() < Date.now()
                            ? "font-semibold text-red-700"
                            : "text-muted-ink"
                        }`}
                      >
                        {formatDueDate(followUp.dueAt)}
                      </p>
                      {followUp.eventId && (
                        <p className="mt-1 text-xs text-muted-ink">
                          Event · {event?.title ?? "Event unavailable"}
                        </p>
                      )}
                      {followUp.notes && (
                        <p className="mt-2 whitespace-pre-wrap text-sm text-muted-ink">
                          {followUp.notes}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end gap-3 border-t border-warm-border pt-3">
                    {followUp.status === "open" && (
                      <button
                        onClick={() => snooze(followUp)}
                        className="text-xs font-medium text-muted-ink"
                      >
                        Snooze 1 day
                      </button>
                    )}
                    <button
                      onClick={() => openEdit(followUp)}
                      className="text-xs font-medium text-bark-light"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => deleteFollowUp(followUp.id)}
                      className="text-xs font-medium text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <Sheet
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditing(undefined)
        }}
        title={editing ? "Edit Follow-up" : "New Follow-up"}
      >
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="follow-up-title"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
            >
              Follow-up
            </label>
            <input
              id="follow-up-title"
              required
              autoFocus
              value={form.title}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
              placeholder="Call about Sunday’s visit"
              className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink placeholder:text-muted-ink/50 focus:outline-none focus:ring-2 focus:ring-bark/20"
            />
          </div>
          <div>
            <label
              htmlFor="follow-up-contact"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
            >
              Contact
            </label>
            <select
              id="follow-up-contact"
              required
              value={form.contactId}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  contactId: event.target.value,
                }))
              }
              className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
            >
              <option value="">Choose a contact</option>
              {editing?.contactId &&
                !contacts.some(
                  (contact) => contact.id === editing.contactId,
                ) && (
                  <option value={editing.contactId}>Contact unavailable</option>
                )}
              {contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                </option>
              ))}
            </select>
            {contacts.length === 0 && (
              <p className="mt-1.5 text-xs text-muted-ink">
                Add a contact first to create a linked follow-up.
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="follow-up-event"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
            >
              Related event{" "}
              <span className="font-normal normal-case">(optional)</span>
            </label>
            <select
              id="follow-up-event"
              value={form.eventId}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  eventId: event.target.value,
                }))
              }
              className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
            >
              <option value="">No related event</option>
              {editing?.eventId &&
                !events.some((event) => event.id === editing.eventId) && (
                  <option value={editing.eventId}>Event unavailable</option>
                )}
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title} ·{" "}
                  {new Date(event.startTime).toLocaleDateString()}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="follow-up-due"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
            >
              Due date and time
            </label>
            <input
              id="follow-up-due"
              type="datetime-local"
              required
              value={form.dueAt}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  dueAt: event.target.value,
                }))
              }
              className="w-full rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink"
            />
          </div>
          <div>
            <label
              htmlFor="follow-up-reminder"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
            >
              Remind me
            </label>
            <select
              id="follow-up-reminder"
              value={form.reminderLeadMinutes}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  reminderLeadMinutes: event.target.value,
                }))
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
          <div>
            <label
              htmlFor="follow-up-notes"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted-ink"
            >
              Notes <span className="font-normal normal-case">(optional)</span>
            </label>
            <textarea
              id="follow-up-notes"
              rows={3}
              value={form.notes}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  notes: event.target.value,
                }))
              }
              placeholder="A brief private reminder"
              className="w-full resize-none rounded-xl border border-warm-border bg-sand/40 px-4 py-3 text-ink placeholder:text-muted-ink/50 focus:outline-none focus:ring-2 focus:ring-bark/20"
            />
          </div>
          <button
            type="submit"
            disabled={contacts.length === 0}
            className="mt-1 w-full rounded-xl bg-bark py-3.5 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {editing ? "Save Changes" : "Add Follow-up"}
          </button>
        </form>
      </Sheet>
    </div>
  )
}
