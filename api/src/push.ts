/**
 * Expo Push Notifications ueber `fetch`.
 *
 * Versand laeuft gebuendelt (bis zu 100 Nachrichten pro Request — Expo-Limit)
 * wegen des Subrequest-Limits auf dem kostenlosen Workers-Plan. Aufrufer
 * nutzen `c.executionCtx.waitUntil(...)`, damit die HTTP-Antwort nicht auf
 * den Push-Dienst wartet.
 */

import type { Env } from "./types";
import { getPushTokensForUsers, setPushToken } from "./db/users";

const DEFAULT_EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_BATCH_SIZE = 100;

export interface PushPayload {
  userId: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

/**
 * Sendet eine einzelne Push-Benachrichtigung an einen Nutzer.
 * Wirft niemals — ein fehlgeschlagener Push darf die ausloesende Aktion nie
 * scheitern lassen.
 */
export async function sendPushNotification(
  env: Env,
  userId: string,
  title: string,
  body: string,
  data: Record<string, unknown> = {}
): Promise<void> {
  await sendPushNotificationsBatch(env, [{ userId, title, body, data }]);
}

/**
 * Sendet mehrere Push-Benachrichtigungen gebuendelt in moeglichst wenigen
 * HTTP-Requests (max. 100 pro Expo-Request).
 */
export async function sendPushNotificationsBatch(
  env: Env,
  notifications: PushPayload[]
): Promise<void> {
  if (notifications.length === 0) return;

  const pushUrl = env.EXPO_PUSH_URL || DEFAULT_EXPO_PUSH_URL;

  try {
    const uniqueUserIds = Array.from(new Set(notifications.map((n) => n.userId)));
    const tokenMap = await getPushTokensForUsers(env.DB, uniqueUserIds);

    const messages: {
      userId: string;
      payload: {
        to: string;
        title: string;
        body: string;
        data: Record<string, unknown>;
        sound: "default";
      };
    }[] = [];

    for (const item of notifications) {
      const token = tokenMap.get(item.userId);
      if (!token) continue;
      messages.push({
        userId: item.userId,
        payload: {
          to: token,
          title: item.title,
          body: item.body,
          data: item.data || {},
          sound: "default",
        },
      });
    }

    if (messages.length === 0) return;

    for (let i = 0; i < messages.length; i += EXPO_BATCH_SIZE) {
      const chunk = messages.slice(i, i + EXPO_BATCH_SIZE);
      // Einzeln als Objekt senden, wenn genau eine Nachricht ansteht — identische
      // JSON-Form wie bisher in server/push.js (tests/push.test.js liest body.to).
      const bodyPayload = chunk.length === 1 ? chunk[0].payload : chunk.map((m) => m.payload);

      const res = await fetch(pushUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) {
        console.warn(`[Push] Expo push service responded ${res.status}`);
        continue;
      }

      const json = (await res.json().catch(() => null)) as {
        data?:
          | { status?: string; message?: string; details?: { error?: string } }
          | { status?: string; message?: string; details?: { error?: string } }[];
      } | null;

      const tickets = Array.isArray(json?.data)
        ? json.data
        : json?.data
          ? [json.data]
          : [];

      for (let idx = 0; idx < tickets.length; idx++) {
        const ticket = tickets[idx];
        const recipient = chunk[idx];
        if (!ticket || !recipient) continue;
        if (ticket.status === "error") {
          console.warn(`[Push] Delivery error for user ${recipient.userId}: ${ticket.message}`);
          if (ticket.details?.error === "DeviceNotRegistered") {
            await setPushToken(env.DB, recipient.userId, null);
          }
        }
      }
    }
  } catch (err) {
    console.warn("[Push] Failed to send notification batch:", err instanceof Error ? err.message : err);
  }
}
