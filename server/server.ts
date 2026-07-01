import next from "next";
import express from "express";
import http from "http";
import { Server } from "socket.io";

const dev = process.env.NODE_ENV !== "production";

const nextApp = next({ dev });
const handle = nextApp.getRequestHandler();

const onlineUsers: Record<string, boolean> = {};
const lastSeenUsers: Record<string, string> = {};

nextApp.prepare().then(() => {
  const expressApp = express();

  const server = http.createServer(expressApp);

  const io = new Server(server, {
    cors: {
      origin: "*",
    },
  });

  io.on("connection", (socket) => {
    console.log("Connected:", socket.id);

    // Online Users Count
    io.emit("online-users", io.engine.clientsCount);

    // Join Room
    socket.on("join-room", ({ room, user }) => {
      socket.join(room);

      socket.data.username = user;
      socket.data.room = room;

      onlineUsers[user] = true;

      io.emit("users-status", {
        onlineUsers,
        lastSeenUsers,
      });

      io.to(room).emit("system-message", {
        user: "System",
        text: `${user} joined ${room}`,
        room,
        time: new Date().toLocaleTimeString(),
        type: "system",
      });
    });

    // Send Message
    socket.on("send-message", (data) => {
      io.to(data.room).emit("receive-message", {
        ...data,
        type: "user",
      });
    });

    // Typing
    socket.on("typing", ({ room, user }) => {
      socket.broadcast.to(room).emit("user-typing", user);
    });

    // Disconnect
    socket.on("disconnect", () => {
      if (socket.data.username) {
        onlineUsers[socket.data.username] = false;

        lastSeenUsers[socket.data.username] =
          new Date().toLocaleString();
      }

      io.emit("online-users", io.engine.clientsCount);

      io.emit("users-status", {
        onlineUsers,
        lastSeenUsers,
      });

      if (socket.data.room) {
        io.to(socket.data.room).emit("system-message", {
          user: "System",
          text: `${socket.data.username} left chat`,
          room: socket.data.room,
          time: new Date().toLocaleTimeString(),
          type: "system",
        });
      }

      console.log("Disconnected:", socket.id);
    });
  });

  // Let Next.js handle all HTTP requests
  expressApp.use((req, res) => {
    return handle(req, res);
  });

  const PORT = Number(process.env.PORT) || 3000;

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });
});