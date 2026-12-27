import 'expo-sqlite/localStorage/install';

import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';

const HANDLED_KEY = 'steppa:handled-notifications';
/** How many handled taps to remember; old ones can't come back once their notification is gone. */
const HANDLED_LIMIT = 30;

function handledIds(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(HANDLED_KEY) ?? '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** Records a tap as handled; false if it already was. */
function markHandled(id: string): boolean {
  const ids = handledIds();
  if (ids.includes(id)) return false;
  try {
    localStorage.setItem(HANDLED_KEY, JSON.stringify([...ids, id].slice(-HANDLED_LIMIT)));
  } catch {}
  return true;
}

/**
 * Opens what a tapped notification is about (its `data.url`, e.g. a day's recap). A tap that
 * launched the app waits until `ready`: past any launch update restart, signed in and unlocked.
 *
 * Each tap opens once. Android hands the app its original launch intent again when it's reopened
 * from recents after being closed, and expo-notifications reports that old tap as new, which
 * reopened yesterday's recap on a later launch.
 */
export function useNotificationRoutes(ready: boolean) {
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!ready || !response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const url = response.notification.request.content.data?.url;
    // Handled once: cleared, a later unlock doesn't open it again.
    Notifications.clearLastNotificationResponse();
    if (!markHandled(response.notification.request.identifier)) return;
    if (typeof url === 'string') router.push(url as Href);
  }, [ready, response]);
}
