import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { pubClient, subClient } from './redisClient.js';
import { connectionManager } from './connectionManager.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for express REST endpoints
app.use(cors({
  origin: '*', // For development, allow all origins
  methods: ['GET', 'POST']
}));
app.use(express.json());

// Create HTTP server
const httpServer = createServer(app);

// Initialize Socket.io
const io = new Server(httpServer, {
  cors: {
    origin: '*', // Allow all origins for socket connection
    methods: ['GET', 'POST']
  }
});

// Socket.io Connection Management
io.on('connection', (socket) => {
  // Retrieve userId from handshakes (supporting both auth payload or query parameters)
  const userId = socket.handshake.auth?.userId || socket.handshake.query?.userId;

  if (!userId) {
    console.log(`[Socket] Rejected connection from socket ${socket.id} due to missing userId.`);
    socket.disconnect(true);
    return;
  }

  // Bind connection details to the socket instance for easy cleanup on disconnect
  socket.userId = userId;
  connectionManager.addConnection(userId, socket.id);

  socket.on('disconnect', () => {
    connectionManager.removeConnection(socket.userId, socket.id);
  });

  // Latency measurement handler
  socket.on('ping_latency', (callback) => {
    if (typeof callback === 'function') {
      callback();
    }
  });
});

// Redis Subscription logic
// Subscribe the subscriber client to the 'notifications' channel
await subClient.subscribe('notifications', (message) => {
  try {
    const payload = JSON.parse(message);
    const { userId, message: text, type } = payload;

    if (!userId || !text) {
      console.warn('[Redis Subscriber] Received malformed message: ', message);
      return;
    }

    // Get active socket IDs for targeted userId
    const socketIds = connectionManager.getSockets(userId);

    if (socketIds.length > 0) {
      // Emit the event only to the targeted user's active sockets
      socketIds.forEach(socketId => {
        io.to(socketId).emit('notification', {
          userId,
          message: text,
          type: type || 'info',
          timestamp: new Date().toISOString()
        });
      });
      console.log(`[Redis Subscriber] Successfully routed notification to ${userId} (${socketIds.length} active sockets)`);
    } else {
      console.log(`[Redis Subscriber] User ${userId} is currently offline. Notification discarded.`);
    }
  } catch (error) {
    console.error('[Redis Subscriber] Failed to process incoming Pub/Sub message: ', error);
  }
});

// Helper to automatically detect notification severity based on content keywords
function detectSeverity(message) {
  const msg = (message || '').toLowerCase();
  
  const errorKeywords = ['error', 'danger', 'critical', 'failed', 'failure', 'unauthorized', 'crashed', 'broken', 'denied', 'exception', 'down', 'fatal', 'stop'];
  const warningKeywords = ['warning', 'warn', 'alert', 'latency', 'high', 'low', 'risk', 'exceeded', 'capacity', 'attention', 'pending', 'limit'];
  const successKeywords = ['success', 'approved', 'done', 'completed', 'passed', 'created', 'solved', 'verified', 'resolved', 'win', 'won', 'accepted', 'fixed', 'online'];

  if (errorKeywords.some(kw => msg.includes(kw))) return 'error';
  if (warningKeywords.some(kw => msg.includes(kw))) return 'warning';
  if (successKeywords.some(kw => msg.includes(kw))) return 'success';
  return 'info';
}

// Phase 3: The Trigger API
// Any server/service can post to this endpoint to push a notification globally
app.post('/api/notify', async (req, res) => {
  const { userId, message, type } = req.body;

  if (!userId || !message) {
    return res.status(400).json({ error: 'Fields "userId" and "message" are required.' });
  }

  // Detect severity if type is omitted, undefined, or explicitly set to 'auto'
  const resolvedType = (!type || type === 'auto') ? detectSeverity(message) : type;

  const payload = {
    userId,
    message,
    type: resolvedType
  };

  try {
    // Publish message payload to the 'notifications' channel in Redis
    await pubClient.publish('notifications', JSON.stringify(payload));
    console.log(`[Trigger API] Published notification to Redis channel for user: ${userId}`);
    
    return res.status(200).json({
      success: true,
      message: 'Notification published to Redis channel successfully.',
      data: payload
    });
  } catch (error) {
    console.error('[Trigger API] Failed to publish message: ', error);
    return res.status(500).json({ error: 'Failed to publish notification to message broker.' });
  }
});

// Start listening
httpServer.listen(PORT, () => {
  console.log(`Notification Backend Server running on http://localhost:${PORT}`);
});
