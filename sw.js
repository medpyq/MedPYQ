// Handle our notification clicks before Firebase registers its own default handler.
const MEDPYQ_RECALL_URL = 'https://medpyq.com/recall-engine.html';
const MEDPYQ_NOTIFICATION_ICON = 'https://medpyq.com/favicon.png';
const MEDPYQ_HOSTS = new Set(['medpyq.com', 'www.medpyq.com', 'medpyq.github.io',
    'medpyq-elearning.web.app', 'medpyq-elearning.firebaseapp.com']);

function isRecallTarget(value) {
    try {
        const url = new URL(value, self.location.href);
        return url.protocol === 'https:' && MEDPYQ_HOSTS.has(url.hostname) &&
            /(?:^|\/)recall-engine\.html\/?$/i.test(url.pathname);
    } catch (_) { return false; }
}

function notificationTarget(value) {
    try {
        const url = new URL(value || MEDPYQ_RECALL_URL, self.location.href);
        if (isRecallTarget(url.href)) {
            return MEDPYQ_RECALL_URL + url.search + url.hash;
        }
        if (url.protocol === 'https:' && MEDPYQ_HOSTS.has(url.hostname)) return url.href;
    } catch (_) { /* Ignore malformed URLs. */ }
    return MEDPYQ_RECALL_URL;
}

self.addEventListener('notificationclick', function(event) {
    const data = event.notification.data || {};
    // Firebase may attach its own notification payload to older notifications.
    const message = data.FCM_MSG;
    const rawUrl = data.url || message?.data?.url || message?.fcmOptions?.link ||
        message?.notification?.click_action || message?.notification?.clickAction;
    if (!data.url && !rawUrl) return; // Let the Firebase SDK handle unrelated clicks.
    const url = notificationTarget(rawUrl);
    if (!data.url && !isRecallTarget(rawUrl)) return;
    event.stopImmediatePropagation();
    event.notification.close();
    event.waitUntil(clients.openWindow(url));
});

// Import Firebase scripts for the Service Worker
importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js');

// Initialize Firebase in the background
const firebaseConfig = {
    apiKey: "AIzaSyAp8tKgVyc6PC-yt0Nv4nOOtH8B8jCaSYE",
    authDomain: "medpyq-elearning.firebaseapp.com",
    databaseURL: "https://medpyq-elearning-default-rtdb.firebaseio.com",
    projectId: "medpyq-elearning",
    messagingSenderId: "851775924721",
    appId: "1:851775924721:web:7d40eb80e421df7ebefc50"
};

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

// This runs when the browser is CLOSED and the server sends a push
messaging.onBackgroundMessage((payload) => {
    console.log('[sw.js] Received background message ', payload);

    const notificationTitle = payload.data?.title || payload.notification?.title || 'MedPYQ Alert';
    
    const targetUrl = notificationTarget(payload.data?.url || payload.fcmOptions?.link ||
        payload.notification?.click_action || payload.notification?.clickAction);
    const notificationOptions = {
        body: payload.data?.body || payload.notification?.body || "",
        icon: MEDPYQ_NOTIFICATION_ICON,
        badge: MEDPYQ_NOTIFICATION_ICON,
        data: { url: targetUrl }
    };

    return self.registration.showNotification(notificationTitle, notificationOptions);
});

