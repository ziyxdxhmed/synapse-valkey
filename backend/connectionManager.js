/**
 * ConnectionManager tracks active user socket connections.
 * In a production environment, this state would ideally be distributed (e.g., via sticky sessions or Redis).
 * For this hackathon prototype, we keep it in-memory using a Map of userId to a Set of socket.ids
 * to handle multiple tabs/devices for the same user.
 */
class ConnectionManager {
  constructor() {
    this.userSockets = new Map();
  }

  /**
   * Register a new socket connection for a given user.
   * @param {string} userId - The unique identifier of the user
   * @param {string} socketId - The socket.id of the incoming connection
   */
  addConnection(userId, socketId) {
    if (!userId) return;
    if (!this.userSockets.has(userId)) {
      this.userSockets.set(userId, new Set());
    }
    this.userSockets.get(userId).add(socketId);
    console.log(`[ConnectionManager] Associated socket ${socketId} with user ${userId}. Active sockets: ${this.userSockets.get(userId).size}`);
  }

  /**
   * Remove a socket connection from tracking.
   * @param {string} userId - The unique identifier of the user
   * @param {string} socketId - The socket.id of the disconnecting client
   */
  removeConnection(userId, socketId) {
    if (!userId || !this.userSockets.has(userId)) return;

    const sockets = this.userSockets.get(userId);
    sockets.delete(socketId);
    console.log(`[ConnectionManager] Disconnected socket ${socketId} for user ${userId}.`);

    // Clean up key if there are no more active connections
    if (sockets.size === 0) {
      this.userSockets.delete(userId);
      console.log(`[ConnectionManager] Cleaned up entry for user ${userId} (no active connections).`);
    }
  }

  /**
   * Retrieve all socket IDs associated with a specific user.
   * @param {string} userId - The unique identifier of the user
   * @returns {string[]} An array of socket IDs
   */
  getSockets(userId) {
    if (!userId) return [];
    const sockets = this.userSockets.get(userId);
    return sockets ? Array.from(sockets) : [];
  }
}

export const connectionManager = new ConnectionManager();
