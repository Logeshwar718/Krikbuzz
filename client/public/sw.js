self.addEventListener("push", (event) => {
    let payload = {};

    try {
        payload = event.data ? event.data.json() : {};
    } catch {
        payload = {
            body: event.data?.text() || "A wicket has fallen!"
        };
    }

    const title = payload.title || "Krikbuzz Live - Wicket!";
    const options = {
        body: payload.body || payload.message || "A wicket has fallen in a live match.",
        tag: payload.tag || `wicket-${payload.matchId || "live"}`,
        renotify: true,
        data: {
            matchId: payload.matchId || null,
            url: payload.url || (
                payload.matchId
                    ? `/matches/${encodeURIComponent(payload.matchId)}`
                    : "/dashboard"
            )
        }
    };

    event.waitUntil(
        self.registration.showNotification(title, options)
    );
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();

    const targetPath = event.notification.data?.url || "/dashboard";
    const targetUrl = new URL(targetPath, self.location.origin).href;

    event.waitUntil(
        clients.matchAll({
            type: "window",
            includeUncontrolled: true
        }).then((windowClients) => {
            for (const client of windowClients) {
                if (client.url.startsWith(self.location.origin)) {
                    return client.navigate(targetUrl).then(() => client.focus());
                }
            }

            return clients.openWindow(targetUrl);
        })
    );
});