const WebSocket = require('ws');
const axios = require('axios');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const { SocksProxyAgent } = require('socks-proxy-agent');
const { HttpsProxyAgent } = require('https-proxy-agent');
const fs = require('fs').promises;
const path = require('path');
const readline = require('readline');

// Create readline interface for user input
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

// Function to get user input
function question(query) {
    return new Promise((resolve) => {
        rl.question(query, resolve);
    });
}

// Configuration
const WSS_URL = 'wss://scd.canvasland.net/ws';
const API_URL = 'https://canvasland.net/api';
const MAX_RETRIES = 3;
const RETRY_DELAY = 5000; // 5 seconds
const PING_INTERVAL = 30000; // 30 seconds
const PROXY_CHECK_INTERVAL = 300000; // 5 minutes
const REG_CANVAS_OP = 0xA0;
const ONLINE_COUNTER_OP = 0xA7;
const QUICK_TEST_TIMEOUT = 3000; // 3 seconds for quick test
const FULL_TEST_TIMEOUT = 5000; // 5 seconds for full test
const PARALLEL_TESTS = 20; // Reduced to 20 parallel tests
const QUICK_TEST_BATCH_SIZE = 50; // Reduced to 50 proxies at once
const QUICK_TEST_RETRIES = 1; // Reduced to 1 retry
const TEST_DELAY = 200; // 200ms delay between tests
const BATCH_DELAY = 2000; // 2 second delay between batches
const MAX_CONCURRENT_CONNECTIONS = 10; // Maximum concurrent connection attempts

// Proxy sources (add more as needed)
const PROXY_SOURCES = [
    // HTTP/HTTPS proxies
    'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt',
    'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/http.txt',
    'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt',
    'https://raw.githubusercontent.com/hookzof/socks5_list/master/proxy.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies/http.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies/https.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies/socks4.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies/socks5.txt',
    'https://raw.githubusercontent.com/roosterkid/openproxylist/main/HTTPS_RAW.txt',
    'https://raw.githubusercontent.com/roosterkid/openproxylist/main/SOCKS4_RAW.txt',
    'https://raw.githubusercontent.com/roosterkid/openproxylist/main/SOCKS5_RAW.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/http.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/https.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/socks4.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/socks5.txt',
    // Additional sources
    'https://api.proxyscrape.com/v2/?request=getproxies&protocol=http&timeout=10000&country=all&ssl=all&anonymity=all',
    'https://api.proxyscrape.com/v2/?request=getproxies&protocol=socks4&timeout=10000&country=all',
    'https://api.proxyscrape.com/v2/?request=getproxies&protocol=socks5&timeout=10000&country=all',
    'https://raw.githubusercontent.com/clarketm/proxy-list/master/proxy-list-raw.txt',
    'https://raw.githubusercontent.com/sunny9577/proxy-scraper/master/proxies.txt',
    // New sources
    'https://raw.githubusercontent.com/mertguvencli/http-proxy-list/main/proxy-list/data.txt',
    'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/https.txt',
    'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/socks4.txt',
    'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/socks5.txt',
    'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/https.txt',
    'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/socks4.txt',
    'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/socks5.txt',
    'https://raw.githubusercontent.com/hookzof/socks5_list/master/proxy.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/http.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/https.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/socks4.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/socks5.txt',
    'https://raw.githubusercontent.com/roosterkid/openproxylist/main/HTTPS_RAW.txt',
    'https://raw.githubusercontent.com/roosterkid/openproxylist/main/SOCKS4_RAW.txt',
    'https://raw.githubusercontent.com/roosterkid/openproxylist/main/SOCKS5_RAW.txt',
    'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks4.txt',
    'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks5.txt',
    'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/http.txt',
    'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/https.txt',
    'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/socks4.txt',
    'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/socks5.txt',
    'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt',
    'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/https.txt',
    'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/socks4.txt',
    'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/socks5.txt',
    'https://raw.githubusercontent.com/hookzof/socks5_list/master/proxy.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies/http.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies/https.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies/socks4.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies/socks5.txt',
    'https://raw.githubusercontent.com/roosterkid/openproxylist/main/HTTPS_RAW.txt',
    'https://raw.githubusercontent.com/roosterkid/openproxylist/main/SOCKS4_RAW.txt',
    'https://raw.githubusercontent.com/roosterkid/openproxylist/main/SOCKS5_RAW.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/http.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/https.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/socks4.txt',
    'https://raw.githubusercontent.com/rdavydov/proxy-list/main/proxies_anonymous/socks5.txt',
    // Additional API sources
    'https://proxylist.geonode.com/api/proxy-list?limit=500&page=1&sort_by=lastChecked&sort_type=desc&protocols=http%2Chttps%2Csocks4%2Csocks5',
    'https://proxylist.geonode.com/api/proxy-list?limit=500&page=2&sort_by=lastChecked&sort_type=desc&protocols=http%2Chttps%2Csocks4%2Csocks5',
    'https://proxylist.geonode.com/api/proxy-list?limit=500&page=3&sort_by=lastChecked&sort_type=desc&protocols=http%2Chttps%2Csocks4%2Csocks5',
    'https://proxylist.geonode.com/api/proxy-list?limit=500&page=4&sort_by=lastChecked&sort_type=desc&protocols=http%2Chttps%2Csocks4%2Csocks5',
    'https://proxylist.geonode.com/api/proxy-list?limit=500&page=5&sort_by=lastChecked&sort_type=desc&protocols=http%2Chttps%2Csocks4%2Csocks5'
];

class ProxyManager extends EventEmitter {
    constructor(maxProxies = Infinity) {
        super();
        this.proxies = new Map(); // Map of proxy -> {ws, retries, status, type}
        this.activeConnections = 0;
        this.workingProxies = 0;
        this.totalProxies = 0;
        this.proxyQueue = [];
        this.isTesting = false;
        this.logPrefix = '🔍 [ProxyManager]';
        this.connectionSemaphore = 0; // Track concurrent connections
        this.workingProxiesFile = 'proxies.txt';
        this.existingProxies = new Set();
        this.maxProxies = maxProxies;
    }

    log(message, type = 'info') {
        const timestamp = new Date().toISOString();
        const prefix = {
            info: 'ℹ️',
            success: '✅',
            error: '❌',
            warning: '⚠️',
            debug: '🔍',
            waiting: '⏳',
            sending: '📤',
            receiving: '📥',
            connecting: '🔌',
            disconnecting: '🔌',
            retrying: '🔄',
            testing: '🧪',
            stats: '📊'
        }[type] || 'ℹ️';
        console.log(`${timestamp} ${prefix} ${this.logPrefix} ${message}`);
    }

    generateSessionId() {
        return crypto.randomBytes(16).toString('hex');
    }

    generateRandomIP() {
        return `${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}`;
    }

    generateRandomString(length) {
        return crypto.randomBytes(length).toString('hex').slice(0, length);
    }

    createRegCanvasMessage(canvasId) {
        const buffer = Buffer.allocUnsafe(2);
        buffer.writeUInt8(REG_CANVAS_OP, 0);
        buffer.writeUInt8(canvasId, 1);
        return buffer;
    }

    async registerUser(proxy) {
        const email = `${this.generateRandomString(8)}@gmail.com`;
        const name = this.generateRandomString(12);
        const password = this.generateRandomString(16);

        try {
            // Get captcha first
            const captchaResponse = await axios.get(`${API_URL}/auth/captcha`, {
                proxy: {
                    host: proxy.split(':')[0],
                    port: parseInt(proxy.split(':')[1]),
                    type: 'http'
                }
            });

            const { id: captchaId, text: captchaText } = captchaResponse.data;

            // Register user
            const registerResponse = await axios.post(`${API_URL}/auth/register`, {
                email,
                name,
                password,
                captcha: captchaText,
                captchaid: captchaId
            }, {
                proxy: {
                    host: proxy.split(':')[0],
                    port: parseInt(proxy.split(':')[1]),
                    type: 'http'
                },
                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'https://canvasland.net',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                }
            });

            if (!registerResponse.data.success) {
                throw new Error(registerResponse.data.errors.join(', '));
            }

            // Login to get session cookie
            const loginResponse = await axios.post(`${API_URL}/auth/login`, {
                name,
                password
            }, {
                proxy: {
                    host: proxy.split(':')[0],
                    port: parseInt(proxy.split(':')[1]),
                    type: 'http'
                },
                headers: {
                    'Content-Type': 'application/json',
                    'Origin': 'https://canvasland.net',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                }
            });

            if (!loginResponse.data.success) {
                throw new Error('Login failed after registration');
            }

            const cookies = loginResponse.headers['set-cookie'];
            const sessionCookie = cookies.find(c => c.startsWith('ppfun.session='));
            
            return {
                email,
                name,
                password,
                sessionCookie: sessionCookie.split(';')[0]
            };
        } catch (error) {
            console.error(`Failed to register user via proxy ${proxy}:`, error.message);
            throw error;
        }
    }

    async loadExistingProxies() {
        try {
            const content = await fs.readFile(this.workingProxiesFile, 'utf8');
            const proxies = content.split('\n')
                .map(line => line.trim())
                .filter(line => line && !line.startsWith('#'));
            
            this.existingProxies = new Set(proxies);
            this.log(`Loaded ${this.existingProxies.size} existing proxies from ${this.workingProxiesFile}`, 'info');
        } catch (error) {
            if (error.code !== 'ENOENT') {
                this.log(`Error loading existing proxies: ${error.message}`, 'error');
            } else {
                this.log(`No existing proxies file found, will create new one`, 'info');
            }
        }
    }

    async saveWorkingProxy(proxy) {
        if (this.existingProxies.has(proxy)) {
            this.log(`Proxy ${proxy} already exists in ${this.workingProxiesFile}, skipping save`, 'info');
            return;
        }

        try {
            await fs.appendFile(this.workingProxiesFile, `${proxy}\n`, 'utf8');
            this.existingProxies.add(proxy);
            this.log(`Saved working proxy ${proxy} to ${this.workingProxiesFile}`, 'success');
        } catch (error) {
            this.log(`Error saving proxy ${proxy}: ${error.message}`, 'error');
        }
    }

    async fetchProxies() {
        this.log('Fetching proxies from sources...', 'info');
        const proxySet = new Set();
        const proxyPromises = [];

        // Load existing proxies first
        await this.loadExistingProxies();

        // If we already have enough proxies from existing file, return those
        if (this.existingProxies.size >= this.maxProxies) {
            this.log(`Using ${this.maxProxies} existing proxies from ${this.workingProxiesFile}`, 'info');
            return Array.from(this.existingProxies).slice(0, this.maxProxies);
        }

        // Calculate how many more proxies we need
        const remainingSlots = this.maxProxies - this.existingProxies.size;
        this.log(`Need to fetch ${remainingSlots} more proxies to reach target of ${this.maxProxies}`, 'info');

        // Shuffle sources to get a good mix
        const shuffledSources = [...PROXY_SOURCES].sort(() => Math.random() - 0.5);

        for (const source of shuffledSources) {
            if (proxySet.size >= remainingSlots) {
                this.log(`Reached target proxy count, stopping fetch`, 'info');
                break;
            }

            proxyPromises.push(
                axios.get(source, { 
                    timeout: 10000,
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                    }
                })
                    .then(response => {
                        let proxies = [];
                        if (source.includes('geonode.com')) {
                            const data = response.data;
                            if (data.data && Array.isArray(data.data)) {
                                proxies = data.data.map(p => `${p.ip}:${p.port}`);
                            }
                        } else {
                            proxies = response.data.split('\n')
                                .map(line => line.trim())
                                .filter(line => line && !line.startsWith('#'));
                        }
                        
                        // Add only as many proxies as needed
                        const availableSlots = remainingSlots - proxySet.size;
                        const proxiesToAdd = proxies.slice(0, availableSlots);
                        proxiesToAdd.forEach(proxy => proxySet.add(proxy));
                        
                        this.log(`✅ Fetched ${proxiesToAdd.length} proxies from ${source} (${proxySet.size}/${remainingSlots} total)`, 'success');
                    })
                    .catch(error => {
                        this.log(`❌ Failed to fetch proxies from ${source}: ${error.message}`, 'error');
                    })
            );
        }

        await Promise.all(proxyPromises);
        
        // Combine existing and new proxies
        const allProxies = new Set([...this.existingProxies, ...proxySet]);
        const finalProxies = Array.from(allProxies).slice(0, this.maxProxies);
        
        this.log(`📊 Total proxies available: ${allProxies.size}`, 'stats');
        this.log(`📊 Using ${finalProxies.length} proxies (target: ${this.maxProxies})`, 'stats');
        
        return finalProxies;
    }

    async sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async quickTestProxy(proxy, retryCount = 0) {
        // Skip retry if we've already failed with ECONNREFUSED
        if (retryCount > 0 && this.proxies.has(proxy) && this.proxies.get(proxy).lastError === 'ECONNREFUSED') {
            this.log(`Skipping retry for ${proxy} due to ECONNREFUSED`, 'warning');
            return false;
        }

        this.log(`Testing proxy ${proxy} (attempt ${retryCount + 1}/${QUICK_TEST_RETRIES + 1})`, 'testing');
        
        // Add delay between retries
        if (retryCount > 0) {
            const backoff = Math.min(Math.pow(2, retryCount) * 1000, 5000); // Cap at 5 seconds
            this.log(`Waiting ${backoff}ms before retry ${retryCount + 1} for ${proxy}...`, 'waiting');
            await this.sleep(backoff);
        }

        return new Promise((resolve) => {
            const [host, port] = proxy.split(':');
            const socket = new require('net').Socket();
            let resolved = false;

            this.log(`Connecting to ${proxy}...`, 'connecting');
            const timeout = setTimeout(() => {
                if (!resolved) {
                    resolved = true;
                    socket.destroy();
                    this.log(`Timeout connecting to ${proxy}`, 'error');
                    if (!this.proxies.has(proxy)) {
                        this.proxies.set(proxy, { lastError: 'ETIMEDOUT' });
                    } else {
                        this.proxies.get(proxy).lastError = 'ETIMEDOUT';
                    }
                    if (retryCount < QUICK_TEST_RETRIES) {
                        this.quickTestProxy(proxy, retryCount + 1).then(resolve);
                    } else {
                        resolve(false);
                    }
                }
            }, QUICK_TEST_TIMEOUT);

            socket.connect({
                host,
                port: parseInt(port),
                timeout: QUICK_TEST_TIMEOUT
            }, () => {
                if (!resolved) {
                    resolved = true;
                    clearTimeout(timeout);
                    socket.destroy();
                    this.log(`Successfully connected to ${proxy}`, 'success');
                    if (this.proxies.has(proxy)) {
                        delete this.proxies.get(proxy).lastError;
                    }
                    resolve(true);
                }
            });

            socket.on('error', (error) => {
                if (!resolved) {
                    resolved = true;
                    clearTimeout(timeout);
                    socket.destroy();
                    this.log(`Error connecting to ${proxy}: ${error.code}`, 'error');
                    if (!this.proxies.has(proxy)) {
                        this.proxies.set(proxy, { lastError: error.code });
                    } else {
                        this.proxies.get(proxy).lastError = error.code;
                    }
                    if (retryCount < QUICK_TEST_RETRIES && 
                        (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT')) {
                        this.quickTestProxy(proxy, retryCount + 1).then(resolve);
                    } else {
                        resolve(false);
                    }
                }
            });
        });
    }

    async quickTestBatch(proxies) {
        const chunks = [];
        for (let i = 0; i < proxies.length; i += QUICK_TEST_BATCH_SIZE) {
            chunks.push(proxies.slice(i, i + QUICK_TEST_BATCH_SIZE));
        }

        const results = [];
        const startTime = Date.now();
        let testedCount = 0;
        let successCount = 0;
        
        // Test chunks with delays between them
        for (const chunk of chunks) {
            this.log(`Starting new batch of ${chunk.length} proxies...`, 'testing');
            
            // Process chunk with limited concurrency
            const chunkResults = [];
            for (let i = 0; i < chunk.length; i += MAX_CONCURRENT_CONNECTIONS) {
                const subChunk = chunk.slice(i, i + MAX_CONCURRENT_CONNECTIONS);
                const subResults = await Promise.all(subChunk.map(async (proxy, index) => {
                    if (index > 0) {
                        await this.sleep(TEST_DELAY);
                    }
                    const result = await this.quickTestProxy(proxy);
                    if (result) successCount++;
                    return { proxy, alive: result };
                }));
                chunkResults.push(...subResults);
                
                // Add small delay between sub-chunks
                if (i + MAX_CONCURRENT_CONNECTIONS < chunk.length) {
                    await this.sleep(TEST_DELAY * 2);
                }
            }
            
            results.push(...chunkResults);
            testedCount += chunk.length;
            const progress = ((testedCount / proxies.length) * 100).toFixed(1);
            const timeTaken = Date.now() - startTime;
            const successRate = ((successCount / testedCount) * 100).toFixed(1);
            this.log(`⏳ Quick test progress: ${progress}% (${testedCount}/${proxies.length}) - ${timeTaken}ms elapsed - ${successRate}% success rate`, 'stats');
            
            // Add delay between batches
            if (chunks.indexOf(chunk) < chunks.length - 1) {
                this.log(`Waiting ${BATCH_DELAY}ms before next batch...`, 'waiting');
                await this.sleep(BATCH_DELAY);
            }
        }

        const timeTaken = Date.now() - startTime;
        const aliveProxies = results.filter(r => r.alive).map(r => r.proxy);
        this.log(`⏱️ Quick test of ${proxies.length} proxies completed in ${timeTaken}ms`, 'stats');
        this.log(`✅ Found ${aliveProxies.length} potentially alive proxies (${((aliveProxies.length / proxies.length) * 100).toFixed(1)}% success rate)`, 'stats');
        
        return aliveProxies;
    }

    async testProxy(proxy, retryCount = 0) {
        this.log(`Starting full test for ${proxy} (attempt ${retryCount + 1}/${QUICK_TEST_RETRIES + 1})`, 'testing');
        
        // Add delay between retries
        if (retryCount > 0) {
            const backoff = Math.pow(2, retryCount) * 1000;
            this.log(`Waiting ${backoff}ms before retry ${retryCount + 1} for ${proxy}...`, 'waiting');
            await this.sleep(backoff);
        }

        if (this.proxies.has(proxy)) {
            const proxyData = this.proxies.get(proxy);
            if (proxyData.status === 'working') {
                this.log(`Proxy ${proxy} already marked as working`, 'success');
                return true;
            }
        }

        const proxyTypes = [
            { type: 'http', agent: new HttpsProxyAgent(`http://${proxy}`) },
            { type: 'https', agent: new HttpsProxyAgent(`https://${proxy}`) },
            { type: 'socks4', agent: new SocksProxyAgent(`socks4://${proxy}`) },
            { type: 'socks5', agent: new SocksProxyAgent(`socks5://${proxy}`) }
        ];

        this.log(`Testing ${proxy} with ${proxyTypes.length} proxy types`, 'testing');
        try {
            // Test each proxy type sequentially with delays
            for (const { type, agent } of proxyTypes) {
                this.log(`Testing ${proxy} with ${type}...`, 'testing');
                try {
                    const result = await Promise.race([
                        new Promise((resolve) => {
                            this.log(`Attempting WebSocket connection to ${proxy} via ${type}...`, 'connecting');
                            const ws = new WebSocket(WSS_URL, {
                                agent,
                                headers: {
                                    'Origin': 'https://canvasland.net',
                                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                                },
                                timeout: FULL_TEST_TIMEOUT
                            });

                            ws.on('open', () => {
                                this.log(`WebSocket connection established to ${proxy} via ${type}`, 'success');
                                ws.close();
                                resolve({ success: true, type });
                            });

                            ws.on('error', (error) => {
                                this.log(`WebSocket error for ${proxy} via ${type}: ${error.message}`, 'error');
                                resolve({ success: false });
                            });

                            ws.on('close', (code, reason) => {
                                this.log(`WebSocket closed for ${proxy} via ${type} (code: ${code}, reason: ${reason})`, 'disconnecting');
                            });
                        }),
                        new Promise((_, reject) => {
                            setTimeout(() => {
                                this.log(`WebSocket timeout for ${proxy} via ${type}`, 'error');
                                reject(new Error('timeout'));
                            }, FULL_TEST_TIMEOUT);
                        })
                    ]);

                    if (result.success) {
                        this.log(`Proxy ${proxy} passed test with ${type}`, 'success');
                        this.proxies.set(proxy, { 
                            ws: null, 
                            retries: 0, 
                            status: 'pending',
                            type 
                        });
                        // Save working proxy
                        await this.saveWorkingProxy(proxy);
                        return true;
                    }

                    // Add delay between proxy type tests
                    await this.sleep(TEST_DELAY);
                } catch (error) {
                    this.log(`Error testing ${proxy} with ${type}: ${error.message}`, 'error');
                    // Add delay after error
                    await this.sleep(TEST_DELAY);
                }
            }

            this.log(`Proxy ${proxy} failed all proxy type tests`, 'error');
            if (retryCount < QUICK_TEST_RETRIES) {
                const backoff = Math.pow(2, retryCount) * 1000;
                this.log(`Retrying full test for ${proxy} in ${backoff}ms...`, 'retrying');
                await this.sleep(backoff);
                return this.testProxy(proxy, retryCount + 1);
            }
        } catch (error) {
            this.log(`Error during full test of ${proxy}: ${error.message}`, 'error');
            if (retryCount < QUICK_TEST_RETRIES) {
                const backoff = Math.pow(2, retryCount) * 1000;
                this.log(`Retrying full test for ${proxy} in ${backoff}ms...`, 'retrying');
                await this.sleep(backoff);
                return this.testProxy(proxy, retryCount + 1);
            }
        }

        return false;
    }

    async testProxyBatch(proxies) {
        const chunks = [];
        for (let i = 0; i < proxies.length; i += PARALLEL_TESTS) {
            chunks.push(proxies.slice(i, i + PARALLEL_TESTS));
        }

        const results = [];
        const startTime = Date.now();
        
        // Test chunks with delays between them
        for (const chunk of chunks) {
            this.log(`Starting new batch of ${chunk.length} proxies for full test...`, 'testing');
            const chunkResults = await Promise.all(chunk.map(async (proxy, index) => {
                // Add small delay between individual proxy tests
                if (index > 0) {
                    await this.sleep(TEST_DELAY);
                }
                return this.testProxy(proxy);
            }));
            
            results.push(...chunk.map((proxy, i) => ({ proxy, working: chunkResults[i] })));
            const timeTaken = Date.now() - startTime;
            this.log(`⏳ Full test progress: ${((chunks.indexOf(chunk) + 1) / chunks.length * 100).toFixed(1)}% - ${timeTaken}ms elapsed`, 'stats');
            
            // Add delay between batches
            if (chunks.indexOf(chunk) < chunks.length - 1) {
                this.log(`Waiting ${BATCH_DELAY}ms before next batch...`, 'waiting');
                await this.sleep(BATCH_DELAY);
            }
        }

        const timeTaken = Date.now() - startTime;
        const workingProxies = results.filter(r => r.working).map(r => r.proxy);
        this.log(`⏱️ Full test of ${proxies.length} proxies completed in ${timeTaken}ms`, 'stats');
        this.log(`✅ Found ${workingProxies.length} working proxies (${((workingProxies.length / proxies.length) * 100).toFixed(1)}% success rate)`, 'stats');

        return workingProxies;
    }

    async createConnection(proxy) {
        this.log(`Creating connection for ${proxy}...`, 'connecting');
        if (!this.proxies.has(proxy)) {
            this.proxies.set(proxy, { ws: null, retries: 0, status: 'pending' });
        }

        const proxyData = this.proxies.get(proxy);
        
        try {
            this.log(`Registering user via ${proxy}...`, 'connecting');
            const userData = await this.registerUser(proxy);
            this.log(`Successfully registered user ${userData.name} via ${proxy}`, 'success');

            this.log(`Creating WebSocket connection for ${userData.name} via ${proxy}...`, 'connecting');
            const ws = new WebSocket(WSS_URL, {
                headers: {
                    'Origin': 'https://canvasland.net',
                    'X-Real-IP': this.generateRandomIP(),
                    'Cookie': userData.sessionCookie,
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                },
                proxy: {
                    host: proxy.split(':')[0],
                    port: parseInt(proxy.split(':')[1]),
                    type: proxyData.type || 'http'
                }
            });

            ws.userData = userData;
            proxyData.ws = ws;
            proxyData.status = 'connecting';

            const connectionTimeout = setTimeout(() => {
                if (ws.readyState !== WebSocket.OPEN) {
                    this.log(`Connection timeout for ${userData.name} via ${proxy}`, 'error');
                    ws.terminate();
                }
            }, 10000);

            ws.on('open', () => {
                clearTimeout(connectionTimeout);
                this.log(`WebSocket connection established for ${userData.name} via ${proxy}`, 'success');
                proxyData.status = 'working';
                proxyData.retries = 0;
                this.workingProxies++;
                this.activeConnections++;

                const registerMsg = this.createRegCanvasMessage(0);
                this.log(`Sending canvas registration for ${userData.name}...`, 'sending');
                ws.send(registerMsg);
                this.log(`Registered ${userData.name} with canvas 0`, 'success');

                const activities = [
                    setInterval(() => {
                        if (ws.readyState === WebSocket.OPEN) {
                            this.log(`Sending ping to ${userData.name}...`, 'sending');
                            ws.ping();
                        }
                    }, 15000),

                    setInterval(() => {
                        if (ws.readyState === WebSocket.OPEN) {
                            const registerMsg = this.createRegCanvasMessage(0);
                            this.log(`Re-registering ${userData.name} with canvas 0...`, 'sending');
                            ws.send(registerMsg);
                        }
                    }, 30000)
                ];

                ws.intervals = activities;
            });

            ws.on('message', (data) => {
                if (data instanceof Buffer) {
                    const opcode = data.readUInt8(0);
                    if (opcode === ONLINE_COUNTER_OP) {
                        const total = data.readUInt16BE(1);
                        this.log(`Received online counter update: ${total} total users (${userData.name} is connected)`, 'receiving');
                        
                        let offset = 3;
                        while (offset < data.length) {
                            const canvasId = data.readUInt8(offset);
                            const count = data.readUInt16BE(offset + 1);
                            this.log(`Canvas ${canvasId}: ${count} users`, 'stats');
                            offset += 3;
                        }

                        if (total < this.activeConnections) {
                            this.log(`Warning: ${userData.name} might not be counted, re-registering...`, 'warning');
                            const registerMsg = this.createRegCanvasMessage(0);
                            ws.send(registerMsg);
                        }
                    }
                } else {
                    const message = data.toString();
                    if (message.startsWith('{')) {
                        try {
                            const json = JSON.parse(message);
                            if (json.type === 'announcement') {
                                this.log(`Announcement for ${userData.name}: ${json.message}`, 'receiving');
                            }
                        } catch (e) {
                            this.log(`Received non-JSON message for ${userData.name}: ${message}`, 'receiving');
                        }
                    }
                }
            });

            ws.on('close', (code, reason) => {
                this.log(`Connection closed for ${userData.name} via ${proxy} (code: ${code}, reason: ${reason})`, 'disconnecting');
                
                if (ws.intervals) {
                    ws.intervals.forEach(interval => clearInterval(interval));
                }

                this.activeConnections--;
                if (proxyData.status === 'working') {
                    this.workingProxies--;
                }

                if (proxyData.retries < MAX_RETRIES) {
                    proxyData.retries++;
                    proxyData.status = 'retrying';
                    this.log(`Retrying ${proxy} for ${userData.name} (attempt ${proxyData.retries}/${MAX_RETRIES})`, 'retrying');
                    setTimeout(() => this.createConnection(proxy), RETRY_DELAY);
                } else {
                    this.log(`Proxy ${proxy} failed after ${MAX_RETRIES} retries for ${userData.name}`, 'error');
                    proxyData.status = 'failed';
                    this.proxies.delete(proxy);
                }
            });

            ws.on('error', (error) => {
                this.log(`Error for ${userData.name} via ${proxy}: ${error.message}`, 'error');
            });

            ws.on('pong', () => {
                this.log(`Received pong from ${userData.name}`, 'receiving');
            });

        } catch (error) {
            this.log(`Failed to create connection for ${proxy}: ${error.message}`, 'error');
            proxyData.status = 'failed';
            this.proxies.delete(proxy);
        }
    }

    async start() {
        this.log('Starting proxy manager...', 'info');
        
        // Load existing proxies first
        await this.loadExistingProxies();
        
        this.log('Fetching proxies...', 'info');
        const proxies = await this.fetchProxies();
        this.totalProxies = proxies.length;
        this.log(`Found ${proxies.length} total proxies`, 'stats');

        this.log('\nQuick testing all proxies...', 'testing');
        this.log(`Using ${QUICK_TEST_RETRIES} retries with ${QUICK_TEST_TIMEOUT}ms timeout`, 'info');
        const startTime = Date.now();
        const aliveProxies = await this.quickTestBatch(proxies);
        const quickTestTime = Date.now() - startTime;
        this.log(`Quick test completed in ${quickTestTime}ms`, 'stats');

        if (aliveProxies.length === 0) {
            this.log('No proxies passed quick test, trying with more lenient settings...', 'warning');
            const QUICK_TEST_TIMEOUT_BACKUP = QUICK_TEST_TIMEOUT;
            const QUICK_TEST_RETRIES_BACKUP = QUICK_TEST_RETRIES;
            QUICK_TEST_TIMEOUT = 10000;
            QUICK_TEST_RETRIES = 3;
            this.log(`Retrying with ${QUICK_TEST_RETRIES} retries and ${QUICK_TEST_TIMEOUT}ms timeout`, 'info');
            const retryProxies = await this.quickTestBatch(proxies);
            QUICK_TEST_TIMEOUT = QUICK_TEST_TIMEOUT_BACKUP;
            QUICK_TEST_RETRIES = QUICK_TEST_RETRIES_BACKUP;
            
            if (retryProxies.length > 0) {
                this.log(`Found ${retryProxies.length} proxies with lenient settings`, 'success');
                aliveProxies.push(...retryProxies);
            }
        }

        if (aliveProxies.length > 0) {
            this.log('\nFull testing alive proxies...', 'testing');
            const workingProxies = await this.testProxyBatch(aliveProxies);
            const fullTestTime = Date.now() - startTime;
            this.log(`Full test completed in ${fullTestTime}ms`, 'stats');
            this.log(`Found ${workingProxies.length} working proxies`, 'success');

            this.log('\nConnecting to working proxies...', 'connecting');
            for (const proxy of workingProxies) {
                await this.createConnection(proxy);
            }
        } else {
            this.log('No proxies passed the quick test, even with lenient settings', 'error');
        }

        // Periodic proxy refresh
        setInterval(async () => {
            console.log('\n🔄 Refreshing proxy list...');
            const newProxies = await this.fetchProxies();
            
            // Test new proxies in parallel batches
            for (let i = 0; i < newProxies.length; i += PARALLEL_TESTS) {
                const batch = newProxies.slice(i, i + PARALLEL_TESTS);
                if (!batch.some(proxy => this.proxies.has(proxy))) {
                    console.log(`\n🧪 Testing new batch ${i/PARALLEL_TESTS + 1}/${Math.ceil(newProxies.length/PARALLEL_TESTS)}`);
                    
                    const workingProxies = await this.testProxyBatch(batch);
                    console.log(`✅ Found ${workingProxies.length} new working proxies in this batch`);

                    // Connect to new working proxies
                    for (const proxy of workingProxies) {
                        await this.createConnection(proxy);
                    }
                }
            }

            // Log stats
            console.log('\n📊 Current Stats:');
            console.log(`- Total Proxies: ${this.totalProxies}`);
            console.log(`- Working Proxies: ${this.workingProxies}`);
            console.log(`- Active Connections: ${this.activeConnections}`);
            console.log(`- Failed Proxies: ${this.totalProxies - this.workingProxies}`);
        }, PROXY_CHECK_INTERVAL);
    }
}

// Main function to handle startup
async function main() {
    console.log('\n🔍 PixelPlanet Proxy Manager');
    console.log('==========================\n');

    // Get user input for number of proxies
    let maxProxies;
    while (true) {
        const input = await question('How many proxies would you like to fetch? (press Enter for unlimited): ');
        if (!input.trim()) {
            maxProxies = Infinity;
            break;
        }
        const num = parseInt(input);
        if (isNaN(num) || num <= 0) {
            console.log('❌ Please enter a valid positive number or press Enter for unlimited');
            continue;
        }
        maxProxies = num;
        break;
    }

    // Get user input for testing mode
    let testingMode;
    while (true) {
        const input = await question('\nSelect testing mode:\n1. Quick test only (faster)\n2. Full test (more reliable)\nEnter 1 or 2: ');
        if (input === '1' || input === '2') {
            testingMode = input;
            break;
        }
        console.log('❌ Please enter 1 or 2');
    }

    // Close readline interface
    rl.close();

    // Create and start proxy manager
    const manager = new ProxyManager(maxProxies);
    
    // Override testing methods based on user selection
    if (testingMode === '1') {
        manager.testProxy = async (proxy) => {
            const result = await manager.quickTestProxy(proxy);
            if (result) {
                await manager.saveWorkingProxy(proxy);
            }
            return result;
        };
        manager.testProxyBatch = manager.quickTestBatch;
    }

    console.log('\n🚀 Starting proxy manager...\n');
    await manager.start().catch(error => {
        console.error('\n❌ Error:', error);
        process.exit(1);
    });
}

// Start the application
main().catch(console.error); 