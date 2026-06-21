import { createClient } from 'redis';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6380';

console.log(`Connecting to Redis at: ${REDIS_URL}`);

// Create a base Redis client
const client = createClient({ url: REDIS_URL });

client.on('error', (err) => {
  console.error('Redis Root Client Error:', err);
});

// Connect the publisher client
await client.connect();
console.log('Redis Publisher Client connected successfully.');

// For subscribing, we must duplicate the connection because a client in subscription mode 
// cannot issue commands other than subscription management.
const pubClient = client;
const subClient = client.duplicate();

subClient.on('error', (err) => {
  console.error('Redis Subscriber Client Error:', err);
});

await subClient.connect();
console.log('Redis Subscriber Client connected successfully.');

export { pubClient, subClient };
