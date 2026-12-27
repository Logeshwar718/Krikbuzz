import { WebSocketServer, WebSocket } from "ws";
import jwt from "jsonwebtoken";
import pool from "../config/database.js";

let wss;

function sendJson(socket, payload) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function verifyWebSocketToken(token) {
  if (!process.env.JWT_SECRET || !token) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: "krikbuzz-live",
    });

    if (!decoded.sub || !decoded.role) {
      return null;
    }

    return {
      id: decoded.sub,
      role: decoded.role,
    };
  } catch {
    return null;
  }
}

export function attachWebSocket(server) {
  wss = new WebSocketServer({
    server,
    path: "/ws",
  });

  wss.on("connection", async (socket, request) => {
    const url = new URL(request.url, "http://localhost");

    const matchId = url.searchParams.get("matchId");
    const token = url.searchParams.get("token");
    const sinceValue = url.searchParams.get("since") || "0";
    const since = Number(sinceValue);

    // Authenticate the WebSocket connection.
    const user = verifyWebSocketToken(token);

    if (!user) {
      socket.close(1008, "Authentication required");
      return;
    }

    if (!matchId) {
      socket.close(1008, "matchId is required");
      return;
    }

    if (!Number.isSafeInteger(since) || since < 0) {
      socket.close(1008, "Invalid sequence number");
      return;
    }

    socket.user = user;
    socket.matchId = matchId;
    socket.replaying = true;
    socket.pendingBalls = new Map();

    try {
      const result = await pool.query(
        `SELECT *
         FROM balls
         WHERE match_id = $1
           AND seq > $2
         ORDER BY seq ASC`,
        [matchId, since]
      );

      let lastSentSeq = since;

      // Replay missed balls in sequence order.
      for (const ball of result.rows) {
        if (socket.readyState !== WebSocket.OPEN) return;

        const seq = Number(ball.seq);

        if (seq <= lastSentSeq) continue;

        sendJson(socket, {
          type: "ball",
          ...ball,
          seq,
        });

        lastSentSeq = seq;
      }

      // Send balls received while replay was in progress.
      const pendingBalls = [...socket.pendingBalls.values()].sort(
        (a, b) => Number(a.seq) - Number(b.seq)
      );

      for (const ball of pendingBalls) {
        if (socket.readyState !== WebSocket.OPEN) return;

        const seq = Number(ball.seq);

        if (seq <= lastSentSeq) continue;

        sendJson(socket, {
          type: "ball",
          ...ball,
          seq,
        });

        lastSentSeq = seq;
      }

      socket.pendingBalls.clear();
      socket.replaying = false;
    } catch (error) {
      console.error("WebSocket replay error:", error);

      socket.close(1011, "Replay failed");
    }

    socket.on("error", (error) => {
      console.error("WebSocket client error:", error);
    });
  });

  wss.on("error", (error) => {
    console.error("WebSocket server error:", error);
  });

  console.log("Authenticated WebSocket server attached at /ws");
}

export function broadcastBall(ball) {
  if (!wss) return;

  const message = {
    type: "ball",
    ...ball,
    seq: Number(ball.seq),
  };

  for (const socket of wss.clients) {
    if (
      socket.readyState !== WebSocket.OPEN ||
      socket.matchId !== String(ball.match_id)
    ) {
      continue;
    }

    if (socket.replaying) {
      socket.pendingBalls.set(Number(ball.seq), ball);
    } else {
      sendJson(socket, message);
    }
  }
}

export function broadcastChatMessage(message) {
  if (!wss) return;

  const payload = {
    type: "chat",
    data: message,
  };

  for (const socket of wss.clients) {
    if (
      socket.readyState === WebSocket.OPEN &&
      socket.matchId === String(message.match_id)
    ) {
      sendJson(socket, payload);
    }
  }
}