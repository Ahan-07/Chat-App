let mediaRecorder;
let audioChunks = [];
let timerInterval;
let seconds = 0;
const socket = io();

// DOM elements (get them first to avoid runtime errors)
const nameInput = document.getElementById("username");
const onlineBox = document.getElementById("onlineBox");
const typing = document.getElementById("typing");
const micBtn = document.getElementById("micBtn");
const recordBar = document.getElementById("recordBar");
const timerEl = document.getElementById("timer");
const chatBox = document.getElementById("chatBox");
const input = document.getElementById("messageInput");

// Use a username - only emit join when user enters a name (not 'Anonymous' on load)
let username = "";
let chatMode = "public"; // public, group, or private
let selectedRecipient = null;
let currentGroupRoom = null; // Track current group room

// Auto-join initial group room
socket.emit('joinRoom', 'general');
currentGroupRoom = 'general';

if (nameInput) {
  nameInput.addEventListener('input', () => {
    username = nameInput.value.trim();
    if (username) {
      socket.emit('join', username);
    }
  });
}

// Update online users UI; server sends array of { id, name }
socket.on("users", (list) => {
  if (!onlineBox) return;
  onlineBox.innerHTML = "";
  const recipientSelect = document.getElementById("recipientSelect");
  if (recipientSelect) {
    recipientSelect.innerHTML = '<option value="">Select user...</option>';
  }
  
  list.forEach(u => {
    const displayName = typeof u === 'string' ? u : u.name;
    const id = (u && u.id) ? u.id : '';
    if (id !== socket.id) { // don't show self
      onlineBox.innerHTML += `<div data-id="${id}" class="text-xs mb-1">🟢 ${displayName}</div>`;
      if (recipientSelect) {
        recipientSelect.innerHTML += `<option value="${id}">${displayName}</option>`;
      }
    }
  });
});

// CHAT MODE SWITCHING
function setChatMode(mode) {
  chatMode = mode;
  const recipientBox = document.getElementById("recipientBox");
  const groupRoomBox = document.getElementById("groupRoomBox");
  const groupRoomDisplay = document.getElementById("groupRoomDisplay");
  const modePublic = document.getElementById("modePublic");
  const modeGroup = document.getElementById("modeGroup");
  const modePrivate = document.getElementById("modePrivate");

  // Reset button colors
  modePublic.className = "flex-1 px-2 py-1 bg-slate-600 rounded text-xs text-white";
  modeGroup.className = "flex-1 px-2 py-1 bg-slate-600 rounded text-xs text-white";
  modePrivate.className = "flex-1 px-2 py-1 bg-slate-600 rounded text-xs text-white";

  // Highlight active button and filter messages
  if (mode === "public") {
    modePublic.className = "flex-1 px-2 py-1 bg-blue-500 rounded text-xs text-white";
    recipientBox.classList.add("hidden");
    groupRoomBox.classList.add("hidden");
    groupRoomDisplay.classList.add("hidden");
    selectedRecipient = null;
    filterMessagesBy("public");
  } else if (mode === "group") {
    modeGroup.className = "flex-1 px-2 py-1 bg-blue-500 rounded text-xs text-white";
    recipientBox.classList.add("hidden");
    groupRoomBox.classList.remove("hidden");
    groupRoomDisplay.classList.remove("hidden");
    if (currentGroupRoom) {
      groupRoomDisplay.innerHTML = `📍 Room: <b>${currentGroupRoom}</b>`;
    }
    filterMessagesBy("group");
  } else if (mode === "private") {
    modePrivate.className = "flex-1 px-2 py-1 bg-blue-500 rounded text-xs text-white";
    recipientBox.classList.remove("hidden");
    groupRoomBox.classList.add("hidden");
    groupRoomDisplay.classList.add("hidden");
    selectedRecipient = null;
    filterMessagesBy("private");
  }
}

// Filter messages by mode - hide/show based on data-mode attribute
function filterMessagesBy(mode) {
  if (!chatBox) return;
  const messages = chatBox.querySelectorAll("[data-mode]");
  messages.forEach(msg => {
    if (msg.getAttribute("data-mode") === mode) {
      msg.style.display = "";
    } else {
      msg.style.display = "none";
    }
  });
}

// PRIVATE / ROOM helpers (don't emit immediately with undefined values)
function sendPrivate(toSocketId) {
  if (!toSocketId) return;
  socket.emit("private", {
    to: toSocketId,
    from: username,
    text: input.value
  });
}

function joinRoom(room = "coding") {
  socket.emit("joinRoom", room);
}

function sendGroupMsg(room = "coding") {
  if (!room) return;
  socket.emit("groupMsg", { room, user: username, text: input.value });
}

// JOIN GROUP ROOM
function joinGroupRoom() {
  const roomInput = document.getElementById("groupRoomInput");
  if (!roomInput || !roomInput.value.trim()) return;
  
  const newRoom = roomInput.value.trim();
  socket.emit('joinRoom', newRoom);
  currentGroupRoom = newRoom;
  
  const groupRoomDisplay = document.getElementById("groupRoomDisplay");
  if (groupRoomDisplay) {
    groupRoomDisplay.innerHTML = `📍 Room: <b>${newRoom}</b>`;
  }
  
  // Clear input
  roomInput.value = "";
  
  // Add notification to chat
  if (chatBox) {
    const notif = document.createElement("div");
    notif.className = "text-xs text-gray-400 px-2 py-1 italic";
    notif.innerText = `✓ Joined group room: ${newRoom}`;
    chatBox.appendChild(notif);
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}

// Text Message
function sendMessage() {
  if (!input || !input.value.trim()) return;

  if (chatMode === "public") {
    socket.emit("message", {
      user: username,
      text: input.value,
    });
  } else if (chatMode === "group") {
    socket.emit("groupMsg", {
      room: currentGroupRoom,
      user: username,
      text: input.value
    });
  } else if (chatMode === "private") {
    const recipientSelect = document.getElementById("recipientSelect");
    const toSocketId = recipientSelect ? recipientSelect.value : null;
    if (toSocketId) {
      socket.emit("private", {
        to: toSocketId,
        from: username,
        text: input.value
      });
    }
  }

  // clear input and wait for server to broadcast the message back (prevents duplicates)
  input.value = "";
}

// Add Text Bubble
function addTextBubble(text) {
  if (!chatBox) return;
  const msg = document.createElement("div");
  msg.className = "bg-blue-500 ml-auto px-4 py-2 rounded-2xl max-w-[75%]";
  msg.innerText = text;
  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
}

// Receive Message - style own vs others (public mode)
socket.on("message", (data) => {
  if (!chatBox) return;
  const div = document.createElement("div");
  div.setAttribute("data-mode", "public");
  const isOwnMessage = data.user === username;
  div.className = isOwnMessage ? "bg-blue-500 ml-auto px-3 py-2 rounded max-w-[75%]" : "bg-slate-700 px-3 py-2 rounded max-w-[75%]";
  div.innerHTML = `<b>${data.user}:</b> ${data.text}`;
  if (chatMode !== "public") div.style.display = "none";
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
});

// Start Recording (guard event listeners in case elements are missing)
if (micBtn) {
  micBtn.addEventListener("mousedown", async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.start();
    audioChunks = [];

    mediaRecorder.ondataavailable = e => audioChunks.push(e.data);

    if (recordBar) recordBar.classList.remove("hidden");
    seconds = 0;
    if (timerEl) timerEl.innerText = "00:00";

    timerInterval = setInterval(() => {
      seconds++;
      if (timerEl) timerEl.innerText = `00:${seconds.toString().padStart(2,"0")}`;
    }, 1000);
  });

  // Stop recording on mouseup and mouseleave
  micBtn.addEventListener("mouseup", stopRecording);
  micBtn.addEventListener("mouseleave", stopRecording);
}

// Stop Recording
function stopRecording() {
  if (!mediaRecorder) return;

  mediaRecorder.stop();
  clearInterval(timerInterval);
  if (recordBar) recordBar.classList.add("hidden");

  mediaRecorder.onstop = () => {
    const audioBlob = new Blob(audioChunks, { type: "audio/webm" });

    // For simple demo, create a local URL
    const audioURL = URL.createObjectURL(audioBlob);

    // Send Voice Message (note: blob URLs are local; for production convert to binary or upload)
    socket.emit("voice", {
      audio: audioURL,
      time: (timerEl) ? timerEl.innerText : "00:00",
      user: username
    });

  };
}

// Voice receive
socket.on("voice", (data) => {
  addVoiceBubble(data.audio, data.time, data.user);
});

// Group Message receive (group mode)
socket.on("groupMsg", (data) => {
  if (!chatBox) return;
  const div = document.createElement("div");
  div.setAttribute("data-mode", "group");
  const isOwnMessage = data.user === username;
  div.className = isOwnMessage ? "bg-blue-500 ml-auto px-3 py-2 rounded max-w-[75%]" : "bg-slate-700 px-3 py-2 rounded max-w-[75%]";
  div.innerHTML = `<b>${data.user}:</b> ${data.text}`;
  if (chatMode !== "group") div.style.display = "none";
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
});

// Private Message receive (private mode)
socket.on("private", (data) => {
  if (!chatBox) return;
  const div = document.createElement("div");
  div.setAttribute("data-mode", "private");
  div.className = "bg-purple-600 px-3 py-2 rounded max-w-[75%] border-2 border-purple-400";
  div.innerHTML = `<b>🔒 ${data.from}:</b> ${data.text}`;
  if (chatMode !== "private") div.style.display = "none";
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
});

// Voice Bubble
function addVoiceBubble(url, time, user) {
  if (!chatBox) return;
  const bubble = document.createElement("div");
  const isOwnMessage = user === username;
  bubble.className = `${isOwnMessage ? 'bg-blue-500 ml-auto' : 'bg-slate-700'} p-3 rounded-2xl flex flex-col items-start gap-2 max-w-[75%]`;

  bubble.innerHTML = `
    <div class="text-sm font-bold">${user ? user : 'Unknown'}</div>
    <div class="flex items-center gap-3">
      <audio controls src="${url}" class="w-40"></audio>
      <span class="text-xs">${time}</span>
    </div>
  `;

  chatBox.appendChild(bubble);
  chatBox.scrollTop = chatBox.scrollHeight;
}

// Emoji Picker
const emojiPicker = document.getElementById("emojiPicker");

function toggleEmoji() {
  if (!emojiPicker) return;
  emojiPicker.classList.toggle("hidden");
}

if (emojiPicker) {
  emojiPicker.addEventListener("emoji-click", event => {
    if (!input) return;
    input.value += event.detail.unicode;
  });
}

// Typing indicator (single listener)
if (input) {
  input.addEventListener("input", () => {
    socket.emit("typing", username);
  });
}

socket.on("typing", (name) => {
  if (!typing) return;
  typing.innerText = name + " is typing...";
  typing.classList.remove("hidden");

  setTimeout(() => {
    typing.classList.add("hidden");
  }, 1000);
});