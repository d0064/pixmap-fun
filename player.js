const WebSocket = require('ws');
const crypto = require('crypto');
const { createClient } = require('redis');

// Configuration
const MIN_PLAYERS = 50;      // Minimum players during night
const MAX_PLAYERS = 210;     // Maximum players during day
const NIGHT_START = 1;       // 1 AM UTC+4
const NIGHT_END = 8;         // 8 AM UTC+4
const CHECK_INTERVAL = 60000; // Check every 1 minute
const CONNECTION_BATCH_SIZE = 10;
const CONNECTION_BATCH_DELAY = 1000;
const REDIS_URL = 'redis://127.0.0.1:6379';
const REG_CANVAS_OP = 0xA0;
const PING_INTERVAL = 30000;
const NIGHT_DECREASE_RATE = 10; // Number of connections to decrease every 30 minutes
const NIGHT_DECREASE_INTERVAL = 1800000; // 30 minutes in milliseconds

// Connection management
const connections = new Map();
let activeConnections = 0;
let targetConnections = MIN_PLAYERS;
let isNightMode = false; 
let realPlayerCount = 0;

// Initialize Redis client
const redis = createClient({ url: REDIS_URL });

function generateSessionId() {
    return crypto.randomBytes(16).toString('hex');
}

function generateRandomIP() {
    return `${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;
}
    
function createRegCanvasMessage(canvasId) {
    const buffer = Buffer.allocUnsafe(2);
    buffer.writeUInt8(REG_CANVAS_OP, 0);
    buffer.writeUInt8(canvasId, 1);
    return buffer;
}

function createConnection(index) {
    const sessionId = generateSessionId();
    const ws = new WebSocket('ws://127.0.0.1:3000/ws', {
        headers: {
            'Origin': 'http://127.0.0.1:3000',
            'X-Real-IP': generateRandomIP(),
            'Authorization': 'Bearer lechninkeliscoolanddemtoo123',
            'Cookie': 'ppfun.session=1; verified=1; mailVerified=1'
        }
    });

    ws.on('open', () => {
        console.log(`Connection ${index} established (${activeConnections + 1}/${targetConnections})`);
        activeConnections++;
        connections.set(index, ws);
        
        // Register with canvas 0 using binary message
        const registerMsg = createRegCanvasMessage(0);
        ws.send(registerMsg);
        console.log(`Sent canvas registration for connection ${index}`);

        // Set up periodic ping to maintain connection
        const interval = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.ping();
            } else {
                clearInterval(interval);
            }
        }, PING_INTERVAL);

        ws.on('close', (code, reason) => {
            clearInterval(interval);
            activeConnections--;
            console.log(`Connection ${index} closed with code ${code} (${activeConnections}/${targetConnections})`);
            connections.delete(index);
            
            // Reconnect if the connection was closed by the server (not by us)
            if (code !== 1000) { // 1000 is normal closure
                console.log(`Attempting to reconnect connection ${index}...`);
                setTimeout(() => {
                    if (activeConnections < targetConnections) {
                        createConnection(index);
                    }
                }, 5000);
            }
        });

        ws.on('error', (error) => {
            console.error(`Connection ${index} error:`, error);
            connections.delete(index);
            // Attempt to reconnect on error
            setTimeout(() => {
                if (activeConnections < targetConnections) {
                    createConnection(index);
                }
            }, 5000);
        });

        // Handle incoming messages
        ws.on('message', (data) => {
            if (data instanceof Buffer) {
                const opcode = data.readUInt8(0);
                console.log(`Connection ${index} received binary message with opcode: 0x${opcode.toString(16)}`);
                
                if (opcode === 0xA7) { // ONLINE_COUNTER_OP
                    const total = data.readUInt16BE(1);
                    console.log(`Connection ${index} received online counter update: ${total} total users`);
                    
                    // Parse canvas-specific counts
                    let offset = 3;
                    while (offset < data.length) {
                        const canvasId = data.readUInt8(offset);
                        const count = data.readUInt16BE(offset + 1);
                        console.log(`Canvas ${canvasId}: ${count} users`);
                        offset += 3;
                    }
                }
            }
        });
    });

    return ws;
}

async function createConnectionsBatch(start, count) {
    for (let i = 0; i < count; i++) {
        if (activeConnections >= targetConnections) {
            console.log('Reached target connections, stopping batch creation');
            break;
        }
        createConnection(start + i);
        await new Promise(resolve => setTimeout(resolve, CONNECTION_BATCH_DELAY));
    }
}

function getCurrentHourUTC4() {
    const now = new Date();
    // Convert to UTC+4
    const utc4 = new Date(now.getTime() + (4 * 60 * 60 * 1000));
    return utc4.getHours();
}

function calculateTargetConnections() {
    const currentHour = getCurrentHourUTC4();
    // Night mode is from 1 AM to 8 AM
    const isNight = (currentHour >= NIGHT_START && currentHour < NIGHT_END) || 
                   (currentHour >= NIGHT_START && currentHour <= 23) || 
                   (currentHour >= 0 && currentHour < NIGHT_END);
    
    if (isNight !== isNightMode) {
        console.log(`🌙 Switching to ${isNight ? 'night' : 'day'} mode`);
        isNightMode = isNight;
    }

    // Calculate progress through the day/night cycle
    let progress;
    if (isNight) {
        // During night (1 AM to 8 AM)
        if (currentHour >= NIGHT_START) {
            // 1 AM to midnight
            progress = (currentHour - NIGHT_START) / 7;
        } else {
            // Midnight to 8 AM
            progress = 1 + (currentHour / NIGHT_END);
        }
        // Gradually decrease to MIN_PLAYERS
        const decreaseFactor = Math.min(1, progress);
        return Math.max(MIN_PLAYERS, Math.floor(MAX_PLAYERS * (1 - decreaseFactor)));
    } else {
        // During day (8 AM to 9 PM)
        progress = (currentHour - NIGHT_END) / (NIGHT_START - NIGHT_END);
        // Gradually increase to MAX_PLAYERS
        const increaseFactor = Math.min(1, progress);
        return Math.min(MAX_PLAYERS, Math.floor(MIN_PLAYERS + (MAX_PLAYERS - MIN_PLAYERS) * increaseFactor));
    }
}

async function getRealPlayerCount() {
    try {
        const online = await redis.get('online:total');
        realPlayerCount = online ? parseInt(online) : 0;
    } catch (error) {
        console.error('Failed to get real player count from Redis:', error);
    }
}

async function manageConnections() {
    await getRealPlayerCount(); // Get real player count from Redis
    
    const newTarget = calculateTargetConnections();
    
    if (newTarget !== targetConnections) {
        console.log(`🎮 Player count adjustment: ${activeConnections} -> ${newTarget}`);
        targetConnections = newTarget;
        
        if (activeConnections < targetConnections) {
            // Need to add connections
            const toAdd = targetConnections - activeConnections;
            const batches = Math.ceil(toAdd / CONNECTION_BATCH_SIZE);
            
            for (let i = 0; i < batches; i++) {
                const batchSize = Math.min(CONNECTION_BATCH_SIZE, toAdd - (i * CONNECTION_BATCH_SIZE));
                await createConnectionsBatch(connections.size, batchSize);
            }
        } else if (activeConnections > targetConnections && isNightMode) {
            // Need to remove connections (only during night)
            const toRemove = Math.min(NIGHT_DECREASE_RATE, activeConnections - targetConnections);
            let removed = 0;
            for (const [index, ws] of connections.entries()) {
                if (removed >= toRemove) break;
                if (ws && ws.readyState === WebSocket.OPEN) {
                    ws.close();
                    connections.delete(index);
                    removed++;
                }
            }
            console.log(`🌙 Night mode: Removed ${removed} connections`);
        }
    }
    
    // Update stats
    console.log(`\n📊 Current Stats:`);
    console.log(`- Simulated Connections: ${activeConnections}`);
    console.log(`- Real Game Players: ${realPlayerCount}`);
    console.log(`- Total Players: ${activeConnections + realPlayerCount}`);
    console.log(`- Target Connections: ${targetConnections}`);
    console.log(`- Mode: ${isNightMode ? 'Night' : 'Day'}`);
    console.log(`- Time (UTC+4): ${getCurrentHourUTC4()}:00`);
}

// Start Redis connection
async function start() {
    try {
        await redis.connect();
        console.log('Connected to Redis');
        
        // Start the management loop
        console.log('🚀 Starting player count manager...');
        setInterval(manageConnections, CHECK_INTERVAL);
        
        // Start night mode decrease timer
        setInterval(() => {
            if (isNightMode && activeConnections > MIN_PLAYERS) {
                manageConnections();
            }
        }, NIGHT_DECREASE_INTERVAL);
    } catch (error) {
        console.error('Failed to connect to Redis:', error);
        process.exit(1);
    }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('🛑 Shutting down...');
    connections.forEach(ws => {
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.close();
        }
    });
    redis.quit();
    process.exit(0);
});

// Start the application
start();
