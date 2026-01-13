const express = require("express");
const app = express();
const http = require("http").createServer(app);
const io = require("socket.io")(http);

app.use(express.static("public"));
// Track connected users as objects: { id: socket.id, name }
let users = [];

io.on("connection", (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  socket.on("join", (name) => {
    // Remove existing user with this socket id (update case)
    users = users.filter(u => u.id !== socket.id);
    // Add or update user with new name
    if (name && name.trim()) {
      users.push({ id: socket.id, name: name.trim() });
    }
    io.emit("users", users);
  });

  socket.on("message", (data) => {
    io.emit("message", data);
  });

  socket.on("voice", (data) => {
    io.emit("voice", data);
  });

  socket.on("typing", (name) => {
    socket.broadcast.emit("typing", name);
  });

  socket.on("private", (data) => {
    // Private message: send to recipient AND echo back to sender
    console.log(`Private message from ${data.from} to ${data.to}: ${data.text}`);
    // Send to recipient
    io.to(data.to).emit("private", data);
    // Echo back to sender so they see their own message
    socket.emit("private", data);
  });

  socket.on("joinRoom", (room) => {
    socket.join(room);
  });

  socket.on("groupMsg", (data) => {
    io.to(data.room).emit("groupMsg", data);
  });

  socket.on("disconnect", () => {
    // Remove the disconnected user by socket id
    users = users.filter(u => u.id !== socket.id);
    io.emit("users", users);
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
