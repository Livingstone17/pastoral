import { useEffect, useRef } from "react"
import type { FollowUp } from "../types"

export function useFollowUpReminders(
  followUps: FollowUp[],
  enabled: boolean,
  updateFollowUp: (followUp: FollowUp) => void,
) {
  const attempted = useRef(new Set<string>())

  useEffect(() => {
    if (
      !enabled ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    ) {
      return
    }

    async function checkReminders() {
      const now = Date.now()
      for (const followUp of followUps) {
        if (followUp.status !== "open" || followUp.reminderLeadMinutes === null)
          continue

        const reminderTime = new Date(
          new Date(followUp.dueAt).getTime() -
            followUp.reminderLeadMinutes * 60_000,
        )
        if (
          Number.isNaN(reminderTime.getTime()) ||
          reminderTime.getTime() > now
        )
          continue

        const reminderKey = `${followUp.id}:${reminderTime.toISOString()}`
        if (
          followUp.reminderSentFor === reminderTime.toISOString() ||
          attempted.current.has(reminderKey)
        ) {
          continue
        }
        attempted.current.add(reminderKey)

        try {
          const options = {
            body: "A pastoral follow-up is due. Open Pastoral to review it.",
            tag: `pastoral-follow-up-${followUp.id}`,
          }
          const registration = await navigator.serviceWorker?.getRegistration()
          if (registration) {
            await registration.showNotification(
              "Pastoral follow-up reminder",
              options,
            )
          } else {
            new Notification("Pastoral follow-up reminder", options)
          }
          updateFollowUp({
            ...followUp,
            reminderSentFor: reminderTime.toISOString(),
          })
        } catch (error) {
          console.error("Unable to show follow-up reminder:", error)
        }
      }
    }

    void checkReminders()
    const intervalId = window.setInterval(() => void checkReminders(), 30_000)
    document.addEventListener("visibilitychange", checkReminders)
    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener("visibilitychange", checkReminders)
    }
  }, [enabled, followUps, updateFollowUp])
}
