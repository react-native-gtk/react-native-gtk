import {act} from 'react';

import type {Content, Response, Spec} from '../src/NativeNotification';
import type {NotificationContent} from '../src/Notification';

// The desktop's notifications, as the portal shows them: those the app sent
// that show, and what the user pressed, which the app hears once it listens.
let shown = new Map<string, Content>();
let listening = false;
let pending: Response[] = [];
let listeners = new Set<(response: Response) => void>();

// Each test starts as a new app does: with no notifications, and not
// listening.
export function reset() {
  shown = new Map();
  listening = false;
  pending = [];
  listeners = new Set();
}

// The app's notifications that show, in the order it sent them, each with its
// ID, as the app sent them.
export function notifications(): ({id: string} & NotificationContent)[] {
  return [...shown].map(([id, {data, ...content}]) => ({
    id,
    ...(content as NotificationContent),
    ...(data === undefined ? {} : {data: JSON.parse(data)}),
  }));
}

// Presses the app's notification with the ID, which the desktop then
// withdraws, as the user does: itself, or with `action`, its button with that
// action.
export async function pressNotification(id: string, action = 'default'): Promise<void> {
  const content = shown.get(id);
  if (content == null) {
    throw new Error(`No notification shows with the ID ${id}`);
  }
  if (action !== 'default' && !content.buttons?.some(button => button.action === action)) {
    throw new Error(`The notification ${id} has no button with the action ${action}`);
  }
  shown.delete(id);
  const response = {id, action, data: content.data ?? ''};
  await act(async () => {
    if (listening) {
      listeners.forEach(listener => listener(response));
    } else {
      pending.push(response);
    }
  });
}

export default {
  // Refuses what the module refuses, as its types allow it.
  async add(id, notification) {
    if (notification.buttons?.some(button => button.action === 'default')) {
      throw new Error("A button's action can't be 'default', which is the notification's own");
    }
    shown.delete(id);
    shown.set(id, notification);
  },
  remove(id) {
    shown.delete(id);
  },
  onResponse(listener: (response: Response) => void) {
    listeners.add(listener);
    return {remove: () => listeners.delete(listener)};
  },
  startListening() {
    listening = true;
    const responses = pending;
    pending = [];
    responses.forEach(response => listeners.forEach(listener => listener(response)));
  },
} as Spec;
