// Native Messaging keeps the credential inside the native host even in the
// local build. Serialize requests and never replay after a crash.
const allowed = "https://www.selahkeep.com";
let port;
let pending;

function connect() {
  const channel = chrome.runtime.connectNative("com.selahkeep.capture");
  channel.onMessage.addListener((result) => {
    if (port !== channel) return;
    const finish = pending;
    pending = undefined;
    finish?.(result);
  });
  channel.onDisconnect.addListener(() => {
    if (port !== channel) return;
    void chrome.runtime.lastError;
    port = undefined;
    const finish = pending;
    pending = undefined;
    finish?.({});
  });
  return channel;
}

// SPA navigation can retain the initial document URL. Require the exact
// browser-supplied top-level origin, never an origin from the message body.
chrome.runtime.onMessageExternal.addListener((message, sender, respond) => {
  if (
    sender.origin !== allowed ||
    sender.frameId !== 0 ||
    !sender.tab ||
    !sender.url?.startsWith(allowed + "/") ||
    pending ||
    !["pair", "receive", "authorize", "forget"].includes(message?.action)
  )
    return false;
  try {
    port ??= connect();
    pending = respond;
    port.postMessage(message);
    return true;
  } catch {
    pending = undefined;
    port?.disconnect();
    port = undefined;
    return false;
  }
});

// This port accepts no commands. Keep event frames separate from RPC replies.
const subscribers = new Set();
let events;
let ready = false;
chrome.runtime.onConnectExternal.addListener((client) => {
  const sender = client.sender;
  if (
    client.name !== "inbox-v1" ||
    sender?.origin !== allowed ||
    sender.frameId !== 0 ||
    !sender.tab ||
    !sender.url?.startsWith(allowed + "/")
  ) {
    client.disconnect();
    return;
  }
  subscribers.add(client);
  client.onDisconnect.addListener(() => {
    subscribers.delete(client);
    if (!subscribers.size) {
      const previous = events;
      events = undefined;
      ready = false;
      previous?.disconnect();
    }
  });
  if (events) {
    if (ready) client.postMessage("ready");
    return;
  }
  try {
    const channel = chrome.runtime.connectNative(
      "com.selahkeep.capture.events",
    );
    events = channel;
    channel.onMessage.addListener((event) => {
      if (events !== channel || (event !== "ready" && event !== "inbox"))
        return;
      if (event === "ready") ready = true;
      if (ready)
        for (const tab of subscribers) {
          try {
            tab.postMessage(event);
          } catch {
            subscribers.delete(tab);
          }
        }
    });
    channel.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      if (events !== channel) return;
      events = undefined;
      ready = false;
      for (const tab of subscribers) tab.disconnect();
      subscribers.clear();
    });
  } catch {
    subscribers.delete(client);
    client.disconnect();
  }
});
