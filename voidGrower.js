const WebSocket = require('ws');
const crypto = require('crypto');
const readline = require('readline');
const fetch = require('node-fetch');
const sharp = require('sharp');

// Make center coordinates variables
let CENTER_X = -32000;
let CENTER_Y = -32000;
const GROWTH_RADIUS = 10;
const NUM_FAKE_CONNECTIONS = 190;
const NUM_PIXEL_CONNECTIONS = 1;
const PING_INTERVAL = 30000;
const CONNECTION_BATCH_SIZE = 50;
const CONNECTION_BATCH_DELAY = 50;
const PIXEL_PLACEMENT_DELAY = 5;
const DARK_BLUE_COLOR = 12;
const CANVAS_ID = 0;

const GROWTH_PATTERNS = {
    CIRCLE: 'circle',
    LINE: 'line',
    RANDOM: 'random',
    SPIRAL: 'spiral',
    IMAGE: 'image'
};

let currentPattern = GROWTH_PATTERNS.RANDOM;
let currentDirection = { x: 1, y: 0 };
let lastPosition = { x: CENTER_X, y: CENTER_Y };
let patternProgress = 0;

// Image drawing variables
let imageData = null;
let imageWidth = 0;
let imageHeight = 0;
let imageStartX = 0;
let imageStartY = 0;
let imageProgress = 0;
let imagePixels = [];

const fakeConnections = [];
const pixelConnections = [];
let activeFakeConnections = 0;
let activePixelConnections = 0;

let currentMomentum = 0.1;
let targetMomentum = 0.1;
let isShuttingDown = false;
let shutdownProgress = 0;
const MOMENTUM_STEP = 0.05;

const overriddenPixels = new Map();

let expansionLines = {
    top: { progress: 0, angle: -Math.PI/2 },
    right: { progress: 0, angle: 0 },
    bottom: { progress: 0, angle: Math.PI/2 },
    left: { progress: 0, angle: Math.PI }
};

// Create readline interface
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function askQuestion(query) {
    return new Promise(resolve => rl.question(query, resolve));
}

async function selectMode() {
    console.log('\nSelect mode:');
    console.log('1 - Placing mode at specified coordinates');
    console.log('2 - Image mode at specified coordinates');
    
    const mode = await askQuestion('Enter mode (1 or 2): ');
    
    if (mode === '1') {
        const coords = await askQuestion('Enter coordinates (format: xxxx_yyyy or -xxxx_-yyyy): ');
        
        // Split the coordinates and handle negative values
        const [xPart, yPart] = coords.split('_');
        CENTER_X = parseInt(xPart);
        CENTER_Y = parseInt(yPart);
        
        console.log(`Starting placing mode at (${CENTER_X}, ${CENTER_Y})`);
        currentPattern = GROWTH_PATTERNS.RANDOM;
        return true;
    } else if (mode === '2') {
        const url = await askQuestion('Enter image URL: ');
        const coords = await askQuestion('Enter top-left coordinates (format: xxxx_yyyy or -xxxx_-yyyy): ');
        
        // Split the coordinates and handle negative values
        const [xPart, yPart] = coords.split('_');
        const x = parseInt(xPart);
        const y = parseInt(yPart);
        
        const success = await loadImage(url, x, y);
        if (!success) {
            console.log('Failed to load image. Please try again.');
            return false;
        }
        return true;
    } else {
        console.log('Invalid mode selected. Please try again.');
        return false;
    }
}

// Update the keypress handler
process.stdin.on('keypress', (str, key) => {
    if (key.name === 't') {
        targetMomentum = Math.min(1.0, targetMomentum + MOMENTUM_STEP);
        console.log(`📈 Increased momentum to ${targetMomentum.toFixed(2)}`);
    } else if (key.name === 'g') {
        targetMomentum = Math.max(0.1, targetMomentum - MOMENTUM_STEP);
        console.log(`📉 Decreased momentum to ${targetMomentum.toFixed(2)}`);
    } else if (key.name === '1') {
        currentPattern = GROWTH_PATTERNS.CIRCLE;
        console.log('🔄 Switched to circle pattern');
    } else if (key.name === '2') {
        currentPattern = GROWTH_PATTERNS.LINE;
        console.log('📏 Switched to line pattern');
    } else if (key.name === '3') {
        currentPattern = GROWTH_PATTERNS.RANDOM;
        console.log('🎲 Switched to random pattern');
    } else if (key.name === '4') {
        currentPattern = GROWTH_PATTERNS.SPIRAL;
        console.log('🌀 Switched to spiral pattern');
    } else if (key.name === '5'	) {
        selectMode();
    } else if (key.ctrl && key.name === 'c') {
        process.emit('SIGINT');
    } else if (key.ctrl && key.name === 'x') {
        process.emit('SIGTERM');
    }
});

function generateSessionId() {
    return crypto.randomBytes(16).toString('hex');
}

function generateRandomIP() {
    return `${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;
}

function createFakeConnection(index) {
    const ws = new WebSocket('ws://127.0.0.1:3000/ws', {
        headers: {
            'Origin': 'http://127.0.0.1:3000',
            'X-Real-IP': generateRandomIP(),
            'Authorization': 'Bearer lechninkeliscoolanddemtoo123',
            'Cookie': 'ppfun.session=1; verified=1; mailVerified=1'
        }
    });
    ws.sessionId = generateSessionId();
    ws.ip = generateRandomIP();
    
    ws.on('open', () => {
        console.log(`🤖 Fake connection ${index} established`);
        activeFakeConnections++;
        fakeConnections.push(ws);
        
        // Send initial handshake
        const handshake = JSON.stringify(['init', ws.sessionId, ws.ip]);
        ws.send(handshake);
        
        // Register with canvas 0 using binary message
        const registerMsg = Buffer.allocUnsafe(2);
        registerMsg.writeUInt8(0xA0, 0); // REG_CANVAS_OP
        registerMsg.writeUInt8(0, 1);    // Canvas ID 0
        ws.send(registerMsg);
        console.log(`Sent canvas registration for connection ${index}`);
    });
    
    ws.on('close', () => {
        console.log(`🤖 Fake connection ${index} closed`);
        activeFakeConnections--;
        fakeConnections = fakeConnections.filter(conn => conn !== ws);
        
        // Attempt to reconnect after a delay
        setTimeout(() => {
            if (isRunning) {
                console.log(`🤖 Reconnecting fake connection ${index}...`);
                createFakeConnection(index);
            }
        }, 5000);
    });
    
    ws.on('error', (error) => {
        console.log(`❌ Error in fake connection ${index}: ${error.message}`);
    });
}

function createPixelConnection(index) {
    const sessionId = generateSessionId();
    const ws = new WebSocket('ws://127.0.0.1:3000/mcws', {
        headers: {
            'Origin': 'http://127.0.0.1:3000',
            'X-Real-IP': generateRandomIP(),
            'Authorization': 'Bearer lechninkeliscoolanddemtoo123',
            'Cookie': 'ppfun.session=1; verified=1; mailVerified=1'
        }
    });

    ws.on('open', () => {
        console.log(`Pixel connection ${index} established (${activePixelConnections + 1}/${NUM_PIXEL_CONNECTIONS})`);
        activePixelConnections++;
        
        // Register for pixel updates
        ws.send(JSON.stringify(['sub', 'pxl']));
        
        const pingInterval = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.ping();
            }
        }, PING_INTERVAL);

        ws.on('message', (data) => {
            try {
                if (data instanceof Buffer) {
                    const opcode = data.readUInt8(0);
                    if (opcode === 0x01) {
                        const i = data.readUInt8(1);
                        const j = data.readUInt8(2);
                        const offset = data.readUInt16LE(3);
                        const color = data.readUInt8(6);
                        
                        const chunkSize = 32;
                        const x = i * chunkSize + (offset % chunkSize);
                        const y = j * chunkSize + Math.floor(offset / chunkSize);
                        
                        const pixelKey = `${x},${y}`;
                        if (placedPixels.has(pixelKey) && color !== DARK_BLUE_COLOR) {
                            console.log(`⚠️ Pixel at (${x}, ${y}) was overridden with color ${color}, will continuously attempt to replace...`);
                            overriddenPixels.set(pixelKey, (overriddenPixels.get(pixelKey) || 0) + 1);
                        }
                    }
                } else {
                    const response = JSON.parse(data);
                    if (response[0] === 'pxl') {
                        const [_, x, y, color] = response;
                        const pixelKey = `${x},${y}`;
                        
                        if (placedPixels.has(pixelKey) && color !== DARK_BLUE_COLOR) {
                            console.log(`⚠️ Pixel at (${x}, ${y}) was overridden with color ${color}, will continuously attempt to replace...`);
                            overriddenPixels.set(pixelKey, (overriddenPixels.get(pixelKey) || 0) + 1);
                        }
                    }
                }
            } catch (e) {
            }
        });

        ws.on('close', () => {
            clearInterval(pingInterval);
            activePixelConnections--;
            console.log(`Pixel connection ${index} closed, attempting to reconnect... (${activePixelConnections}/${NUM_PIXEL_CONNECTIONS})`);
            setTimeout(() => createPixelConnection(index), 5000);
        });

        ws.on('error', (error) => {
            console.error(`Pixel connection ${index} error:`, error);
        });
    });

    pixelConnections[index] = ws;
    return ws;
}

function startOverrideProtection() {
    setInterval(() => {
        overriddenPixels.forEach((retryCount, pixelKey) => {
            const [x, y] = pixelKey.split(',').map(Number);
            for (let i = 0; i < 3; i++) {
                const randomConnection = pixelConnections[Math.floor(Math.random() * pixelConnections.length)];
                if (randomConnection && randomConnection.readyState === WebSocket.OPEN) {
                    const message = JSON.stringify(['setpxl', null, null, x, y, DARK_BLUE_COLOR]);
                    randomConnection.send(message);
                    console.log(`🔄 Retry #${retryCount}: Attempting to replace pixel at (${x}, ${y})`);
                }
            }
        });
    }, 100);
}

async function createConnections() {
    console.log(`Starting to create ${NUM_FAKE_CONNECTIONS} fake connections and ${NUM_PIXEL_CONNECTIONS} pixel connections...`);
    
    for (let i = 0; i < NUM_FAKE_CONNECTIONS; i += CONNECTION_BATCH_SIZE) {
        const batchSize = Math.min(CONNECTION_BATCH_SIZE, NUM_FAKE_CONNECTIONS - i);
        console.log(`Creating batch of ${batchSize} fake connections (${i + 1}-${i + batchSize})...`);
        
        for (let j = 0; j < batchSize; j++) {
            createFakeConnection(i + j);
        }
        
        await new Promise(resolve => setTimeout(resolve, CONNECTION_BATCH_DELAY));
    }
    
    for (let i = 0; i < NUM_PIXEL_CONNECTIONS; i++) {
        createPixelConnection(i);
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    while (activeFakeConnections < NUM_FAKE_CONNECTIONS || activePixelConnections < NUM_PIXEL_CONNECTIONS) {
        console.log(`Waiting for connections... (Fake: ${activeFakeConnections}/${NUM_FAKE_CONNECTIONS}, Pixel: ${activePixelConnections}/${NUM_PIXEL_CONNECTIONS})`);
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    console.log('All connections established!');
}

const placedPixels = new Set();
let isGrowing = true;

function getChunkOfPixel(canvasSize, x, y) {
    const chunkSize = 32;
    const positiveX = x + canvasSize/2;
    const positiveY = y + canvasSize/2;
    const i = Math.max(0, Math.min(255, Math.floor(positiveX / chunkSize)));
    const j = Math.max(0, Math.min(255, Math.floor(positiveY / chunkSize)));
    return [i, j];
}

function getOffsetOfPixel(canvasSize, x, y) {
    const tileSize = 32;
    const modOffset = (canvasSize / 2) % tileSize;
    const cx = (x + modOffset) % tileSize;
    const cy = (y + modOffset) % tileSize;
    return ((cy * tileSize) + cx) & 0xFFFF;
}

function placePixel(connection, x, y, color = null) {
    if (connection.readyState === WebSocket.OPEN) {
        const colorToUse = color || DARK_BLUE_COLOR;
        const pixelKey = `${x},${y}`;
        
        // Only place if not already placed
        if (!placedPixels.has(pixelKey)) {
            console.log(`📌 Placing pixel at (${x}, ${y}) with color ${colorToUse}...`);
            
            const message = JSON.stringify(['setpxl', null, null, x, y, colorToUse]);
            connection.send(message);
            
            // Handle both binary and JSON responses
            const messageHandler = (data) => {
                try {
                    if (data instanceof Buffer) {
                        // Handle binary response
                        const opcode = data.readUInt8(0);
                        if (opcode === 0x01) { // Pixel update opcode
                            const i = data.readUInt8(1);
                            const j = data.readUInt8(2);
                            const offset = data.readUInt16LE(3);
                            const responseColor = data.readUInt8(6);
                            
                            const chunkSize = 32;
                            const responseX = i * chunkSize + (offset % chunkSize);
                            const responseY = j * chunkSize + Math.floor(offset / chunkSize);
                            
                            if (responseX === x && responseY === y) {
                                console.log(`✅ Pixel placed at (${x}, ${y}) with color ${colorToUse}`);
                                placedPixels.add(pixelKey);
                                connection.removeListener('message', messageHandler);
                            } else {
                                console.log(`❌ Pixel placement mismatch at (${x}, ${y})`);
                            }
                        }
                    } else {
                        // Handle JSON response
                        const response = JSON.parse(data);
                        if (response[0] === 'pxl') {
                            console.log(`✅ Pixel placed at (${x}, ${y}) with color ${colorToUse}`);
                            placedPixels.add(pixelKey);
                            connection.removeListener('message', messageHandler);
                        } else {
                            console.log(`❌ Failed to place pixel at (${x}, ${y}): ${data}`);
                        }
                    }
                } catch (e) {
                    console.log(`❌ Error processing response for pixel at (${x}, ${y}): ${e.message}`);
                }
            };
            
            connection.on('message', messageHandler);
        } else {
            console.log(`⏭️ Skipping already placed pixel at (${x}, ${y})`);
        }
    } else {
        console.log(`❌ Connection not open for pixel at (${x}, ${y})`);
    }
}

function distanceFromCenter(x, y) {
    return Math.sqrt(Math.pow(x - CENTER_X, 2) + Math.pow(y - CENTER_Y, 2));
}

function updateMomentum() {
    if (isShuttingDown) {
        shutdownProgress += 0.001;
        targetMomentum = Math.max(0, 0.1 * (1 - shutdownProgress));
    }
    
    currentMomentum += (targetMomentum - currentMomentum) * 0.05;
}

function getNextPixelPosition() {
    if (currentPattern === GROWTH_PATTERNS.IMAGE) {
        if (imageProgress < imagePixels.length) {
            const pixel = imagePixels[imageProgress];
            imageProgress++;
            
            // Log progress
            if (imageProgress % 100 === 0) {
                console.log(`🖼️ Image progress: ${imageProgress}/${imagePixels.length} pixels`);
            }
            
            return { 
                x: pixel.x, 
                y: pixel.y, 
                r: pixel.r,
                g: pixel.g,
                b: pixel.b
            };
        } else {
            console.log('🎉 Image drawing complete!');
            currentPattern = GROWTH_PATTERNS.RANDOM;
            return getNextPixelPosition();
        }
    }
    
    if (placedPixels.size === 0) {
        // Start with the center point
        return { x: CENTER_X, y: CENTER_Y };
    }

    // Calculate current circle radius based on number of placed pixels
    const currentRadius = Math.sqrt(placedPixels.size) * 0.8;
    
    // 70% chance to work on the circle edge
    if (Math.random() < 0.7) {
        // Get a point on the circle edge
        const angle = Math.random() * 2 * Math.PI;
        const radius = currentRadius + (Math.random() - 0.5) * 2; // Small random variation
        
        // Calculate base position
        const baseX = Math.round(CENTER_X + radius * Math.cos(angle));
        const baseY = Math.round(CENTER_Y + radius * Math.sin(angle));
        
        // Add small random offset for natural look
        const offsetX = Math.floor(Math.random() * 3) - 1;
        const offsetY = Math.floor(Math.random() * 3) - 1;
        
        return { 
            x: baseX + offsetX,
            y: baseY + offsetY
        };
    }
    
    // 30% chance to place a dot between center and edge
    const angle = Math.random() * 2 * Math.PI;
    const radius = Math.random() * currentRadius; // Random distance from center to edge
    const x = Math.round(CENTER_X + radius * Math.cos(angle));
    const y = Math.round(CENTER_Y + radius * Math.sin(angle));
    
    return { x, y };
}

async function grow() {
    let modeSelected = false;
    while (!modeSelected) {
        modeSelected = await selectMode();
    }
    
    await createConnections();
    startOverrideProtection();
    let lastUpdate = Date.now();

    while (isGrowing) {
        const now = Date.now();
        const deltaTime = now - lastUpdate;
        lastUpdate = now;

        updateMomentum();

        const pixelsToPlace = Math.max(1, Math.floor(currentMomentum * 3));
        
        if (currentPattern === GROWTH_PATTERNS.IMAGE) {
            console.log(`\n🖼️ Image Drawing Stats:`);
            console.log(`- Progress: ${imageProgress}/${imagePixels.length} pixels`);
            console.log(`- Pixels to place: ${pixelsToPlace}`);
        } else {
            console.log(`\n📊 Growth Stats:`);
            console.log(`- Momentum: ${currentMomentum.toFixed(2)}`);
            console.log(`- Pixels to place: ${pixelsToPlace}`);
            console.log(`- Total pixels placed: ${placedPixels.size}`);
        }
        
        for (let i = 0; i < pixelsToPlace; i++) {
            const nextPos = getNextPixelPosition();
            if (nextPos && !placedPixels.has(`${nextPos.x},${nextPos.y}`)) {
                const randomConnection = pixelConnections[Math.floor(Math.random() * pixelConnections.length)];
                if (nextPos.r !== undefined) {
                    placePixel(randomConnection, nextPos.x, nextPos.y, nextPos.r);
                } else {
                    placePixel(randomConnection, nextPos.x, nextPos.y);
                }
                
                await new Promise(resolve => setTimeout(resolve, 10));
            }
        }
        
        const adjustedDelay = PIXEL_PLACEMENT_DELAY / currentMomentum;
        await new Promise(resolve => setTimeout(resolve, adjustedDelay));
    }
}

let isForceShutdown = false;
process.on('SIGINT', () => {
    console.log('IMMEDIATE SHUTDOWN INITIATED!');
    isGrowing = false;
    isShuttingDown = true;
    currentMomentum = 0;
    
    const intervalIds = Object.keys(global).filter(key => key.startsWith('interval'));
    intervalIds.forEach(id => clearInterval(global[id]));
    
    [...fakeConnections, ...pixelConnections].forEach(ws => {
        if (ws) {
            try {
                ws.terminate();
            } catch (e) {
            }
        }
    });
    
    console.log('All connections terminated. Forcing exit...');
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('FORCE SHUTDOWN INITIATED!');
    isForceShutdown = true;
    isGrowing = false;
    isShuttingDown = true;
    currentMomentum = 0;
    
    const intervalIds = Object.keys(global).filter(key => key.startsWith('interval'));
    intervalIds.forEach(id => clearInterval(global[id]));
    
    [...fakeConnections, ...pixelConnections].forEach(ws => {
        if (ws) {
            try {
                ws.terminate();
            } catch (e) {
            }
        }
    });
    
    console.log('All connections terminated. Forcing exit...');
    
    setTimeout(() => {
        try {
            process.kill(process.pid, 'SIGKILL');
        } catch (e) {
            process.exit(1);
        }
    }, 100);
});

async function loadImage(url, startX, startY) {
    try {
        console.log(`Loading image from ${url}...`);
        
        // Fetch the image
        const response = await fetch(url);
        const buffer = await response.buffer();
        
        // Process with sharp
        const image = await sharp(buffer);
        const metadata = await image.metadata();
        imageWidth = metadata.width;
        imageHeight = metadata.height;
        
        console.log(`Image dimensions: ${imageWidth}x${imageHeight}`);
        
        // Get raw pixel data
        const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
        
        imageStartX = startX;
        imageStartY = startY;
        imageProgress = 0;
        imagePixels = [];
        
        // Convert image to pixel data
        for (let y = 0; y < imageHeight; y++) {
            for (let x = 0; x < imageWidth; x++) {
                const idx = (y * imageWidth + x) * 4;
                const r = data[idx];
                const g = data[idx + 1];
                const b = data[idx + 2];
                const a = data[idx + 3];
                
                // Only skip completely transparent pixels
                if (a === 0) continue;
                
                // Store the actual RGB color
                imagePixels.push({
                    x: x + imageStartX,
                    y: y + imageStartY,
                    r: r,
                    g: g,
                    b: b,
                    a: a
                });
            }
        }
        
        console.log(`Image processed: ${imagePixels.length} pixels to place`);
        currentPattern = GROWTH_PATTERNS.IMAGE;
        return true;
    } catch (error) {
        console.error('Failed to load image:', error);
        return false;
    }
}

grow().catch(console.error);
