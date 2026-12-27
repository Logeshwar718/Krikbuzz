import axios from "axios";

export const API_BASE_URL = (
    import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

// Automatically use secure WebSockets (wss) when the API is hosted on HTTPS.
export const WS_URL = `${API_BASE_URL.replace(/^http/i, "ws")}/ws`;

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        "Content-Type": "application/json"
    }
});

// Automatically attach JWT to protected requests.
api.interceptors.request.use((config) => {
    const token = localStorage.getItem("krikbuzz_token");

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
});

// Push notification API helpers.
export async function getPushPublicKey() {
    const response = await api.get("/api/push/public-key");
    return response.data.publicKey;
}

export async function savePushSubscription(subscription) {
    const response = await api.post("/api/push/subscribe", {
        subscription
    });

    return response.data;
}

export async function removePushSubscription(endpoint) {
    const response = await api.post("/api/push/unsubscribe", {
        endpoint
    });

    return response.data;
}

export default api;