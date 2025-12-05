const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const { PORT } = require('./config');

const setupRoute = require('./routes/setup');
const employeesRoute = require('./routes/employees');
const rolesRoute = require('./routes/roles');
const assignRoute = require('./routes/assign');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

app.use('/api/setup', setupRoute);
app.use('/api/employees', employeesRoute);
app.use('/api/roles', rolesRoute);
app.use('/api/assign', assignRoute);

app.get('/', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

// --- Shared session state ---
let sharedSession = {
  splashDone: false,
  assignments: {},
  employees: []
};

// --- Create HTTP + WebSocket server ---
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

// --- WebSocket logic ---
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Send current state to new client
  socket.emit('stateUpdate', sharedSession);

  // Listen for updates from any client
  socket.on('updateState', (newState) => {
    sharedSession = { ...sharedSession, ...newState };
    io.emit('stateUpdate', sharedSession); // broadcast to all clients
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// --- Start server ---
server.listen(PORT, () => {
  console.log(`Equilibrium running at http://localhost:${PORT}`);
});