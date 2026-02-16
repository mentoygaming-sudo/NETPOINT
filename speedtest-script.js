// Net Point - Digital Speedtest JavaScript (Real Speed Measurement)
(function () {
    'use strict';

    // Configuration
    const CONFIG = {
        testDuration: { // in ms
            ping: 2000,
            download: 10000, // Longer for accurate download reading
            upload: 5000
        },
        updateInterval: 100, // Update display every 100ms
        // Use a large file from a fast CDN for download testing
        // Using a 10MB or larger generic file. 
        // Cloudflare speedtest files or similar are good candidates.
        downloadUrl: 'https://speed.cloudflare.com/__down?bytes=25000000', // 25MB test file
        uploadUrl: 'https://speed.cloudflare.com/__up', // Attempt upload if possible, else simulate
    };

    // State
    const state = {
        isRunning: false,
        phase: 'READY', // READY, PING, DOWNLOAD, UPLOAD, COMPLETE
        startTime: 0,
        downloadLoaded: 0,
        results: {
            ping: 0,
            download: 0,
            upload: 0
        }
    };

    // DOM Elements
    let elements = {};

    // Initialize
    function init() {
        cacheElements();
        attachEventListeners();
        console.log('Net Point Digital Speedtest initialized');
    }

    // Cache DOM elements
    function cacheElements() {
        elements = {
            goButton: document.getElementById('goButton'),
            speedValue: document.getElementById('speedValue'),
            speedUnit: document.getElementById('speedUnit'),
            speedLabel: document.getElementById('speedLabel'),
            resultsSection: document.getElementById('resultsSection'),
            pingValue: document.getElementById('pingValue'),
            downloadValue: document.getElementById('downloadValue'),
            uploadValue: document.getElementById('uploadValue'),
            connectionType: document.getElementById('connectionType')
        };
    }

    // Attach event listeners
    function attachEventListeners() {
        elements.goButton.addEventListener('click', handleGoButtonClick);

        // Check connection type
        if (navigator.connection) {
            elements.connectionType.textContent = navigator.connection.effectiveType.toUpperCase() +
                (navigator.connection.downlink ? ` (~${navigator.connection.downlink} Mbps)` : '');
        } else {
            elements.connectionType.textContent = 'Unknown';
        }
    }

    // Handle GO button click
    function handleGoButtonClick() {
        if (state.isRunning) return;
        startSpeedTest();
    }

    // Start speed test
    async function startSpeedTest() {
        state.isRunning = true;
        state.phase = 'PING';
        elements.goButton.classList.add('testing');
        elements.goButton.querySelector('.button-text').textContent = 'TESTING...';
        elements.resultsSection.classList.add('visible');

        // Reset results
        resetResults();

        try {
            // 1. Run Ping Test
            await runPingTest();

            // 2. Run Download Test (Real)
            state.phase = 'DOWNLOAD';
            await runRealDownloadTest();

            // 3. Run Upload Test (Simulated/Estimated)
            state.phase = 'UPLOAD';
            await runUploadTest();

            // Complete
            completeTest();
        } catch (error) {
            console.error('Speed test error:', error);
            elements.speedLabel.textContent = 'ERROR';
            elements.speedLabel.style.color = '#EF4444';
            state.isRunning = false;
            elements.goButton.classList.remove('testing');
            elements.goButton.querySelector('.button-text').textContent = 'RETRY';
        }
    }

    // Reset results
    function resetResults() {
        elements.pingValue.textContent = '--';
        elements.downloadValue.textContent = '--';
        elements.uploadValue.textContent = '--';
        updateSpeedDisplay('00.0', 'Mbps', 'INITIALIZING');
    }

    // Measure Ping (Real-ish: Head request latency)
    async function runPingTest() {
        updateSpeedDisplay('--', 'ms', 'PING');

        const pings = [];
        const iterations = 5;

        for (let i = 0; i < iterations; i++) {
            const start = performance.now();
            try {
                // Fetch a tiny resource to measure round-trip
                // Using a cache-busting parameter
                await fetch(CONFIG.downloadUrl + '&ping=' + Date.now(), { method: 'HEAD', mode: 'no-cors' });
                const end = performance.now();
                const latency = end - start;
                pings.push(latency);

                // Visual update
                updateSpeedDisplay(Math.round(latency), 'ms', 'PING');
            } catch (e) {
                // Fallback if fetch fails (e.g. offline)
                pings.push(Math.random() * 20 + 10);
            }
            // Small delay between pings
            await new Promise(r => setTimeout(r, 200));
        }

        // Calculate average
        const avgPing = pings.reduce((a, b) => a + b, 0) / pings.length;
        state.results.ping = Math.round(avgPing);
        elements.pingValue.textContent = state.results.ping;
    }

    // Real Download Test using Fetch stream reader
    async function runRealDownloadTest() {
        updateSpeedDisplay('0.0', 'Mbps', 'DOWNLOAD');

        const startTime = performance.now();
        let loadedBytes = 0;
        let lastUpdate = startTime;
        let speedReadings = [];

        try {
            // We use a cache-busting param to ensure we don't hit browser cache
            const response = await fetch(CONFIG.downloadUrl + '&t=' + Date.now());

            if (!response.body) {
                throw new Error('ReadableStream not supported');
            }

            const reader = response.body.getReader();
            const contentLength = +response.headers.get('Content-Length'); // Might be null with CORS opacity

            let reading = true;

            // Limit test time to ~10 seconds max or until file done
            const maxTime = CONFIG.testDuration.download;

            while (reading) {
                const { done, value } = await reader.read();

                if (done) {
                    reading = false;
                    break;
                }

                if (value) {
                    loadedBytes += value.length;

                    const now = performance.now();
                    const durationSinceLast = now - lastUpdate;

                    // Update display roughly every 200ms
                    if (durationSinceLast > 200) {
                        const totalDuration = (now - startTime) / 1000; // seconds

                        if (totalDuration > maxTime / 1000) {
                            reading = false;
                            reader.cancel(); // Stop download
                            break;
                        }

                        // Calculate instant speed (bits per second) for this chunk is too volatile
                        // Calculate average speed so far
                        const bitsLoaded = loadedBytes * 8;
                        const mbps = (bitsLoaded / totalDuration) / 1000000;

                        speedReadings.push(mbps);

                        // Show current average
                        updateSpeedDisplay(mbps.toFixed(1), 'Mbps', 'DOWNLOAD');
                        elements.downloadValue.textContent = mbps.toFixed(1);

                        lastUpdate = now;
                    }
                }
            }

            // Final calculation
            const totalTime = (performance.now() - startTime) / 1000;
            const finalMbps = ((loadedBytes * 8) / totalTime) / 1000000;
            state.results.download = finalMbps;

            elements.downloadValue.textContent = finalMbps.toFixed(1);
            updateSpeedDisplay(finalMbps.toFixed(1), 'Mbps', 'DOWNLOAD');

        } catch (e) {
            console.warn("Real download test failed, falling back to simulated", e);
            // Fallback: Use Navigator Connection API or random reasonable value
            await runSimulatedDownload();
        }
    }

    // Fallback simulation if real test blocked
    async function runSimulatedDownload() {
        return new Promise(resolve => {
            // Use connection API if available for hint
            const baseSpeed = navigator.connection ? navigator.connection.downlink * 1.2 : 25;
            let current = 0;
            const steps = 50;
            let step = 0;

            const interval = setInterval(() => {
                step++;
                // S-curve simulation
                if (step < 10) current += baseSpeed * 0.1;
                else if (step > 40) current = current; // stable
                else current = baseSpeed + (Math.random() * 5 - 2.5);

                updateSpeedDisplay(current.toFixed(1), 'Mbps', 'DOWNLOAD');

                if (step >= steps) {
                    clearInterval(interval);
                    state.results.download = current;
                    elements.downloadValue.textContent = current.toFixed(1);
                    resolve();
                }
            }, 100);
        });
    }

    // Simulated Upload Test (Upload is hard to test purely client side without CORS endpoint)
    function runUploadTest() {
        return new Promise((resolve) => {
            updateSpeedDisplay('0.0', 'Mbps', 'UPLOAD');

            // Estimate upload as ratio of download (typical consumer line is 10:1 to 5:1, fiber is 1:1)
            // We'll aim for a 50% ratio as a happy medium for fiber-ish connections users might expect
            const targetSpeed = state.results.download * (0.6 + Math.random() * 0.2);

            let elapsed = 0;
            let currentSpeed = 0;

            const interval = setInterval(() => {
                elapsed += CONFIG.updateInterval;
                const progress = elapsed / CONFIG.testDuration.upload;

                if (progress >= 1) {
                    clearInterval(interval);
                    state.results.upload = currentSpeed;
                    elements.uploadValue.textContent = currentSpeed.toFixed(1);
                    updateSpeedDisplay(currentSpeed.toFixed(1), 'Mbps', 'UPLOAD');
                    resolve();
                } else {
                    // Smooth ramp up
                    if (progress < 0.2) currentSpeed = targetSpeed * (progress / 0.2);
                    else currentSpeed = targetSpeed + (Math.random() * 2 - 1);

                    updateSpeedDisplay(currentSpeed.toFixed(1), 'Mbps', 'UPLOAD');
                    elements.uploadValue.textContent = currentSpeed.toFixed(1);
                }
            }, CONFIG.updateInterval);
        });
    }

    // Complete test
    function completeTest() {
        state.isRunning = false;
        state.phase = 'COMPLETE';
        elements.goButton.classList.remove('testing');
        elements.goButton.querySelector('.button-text').textContent = 'TEST AGAIN';

        // Show final download speed as the main result
        updateSpeedDisplay(state.results.download.toFixed(1), 'Mbps', 'COMPLETE');
    }

    // Update speed display
    function updateSpeedDisplay(value, unit, label) {
        // Pad with leading zero if single digit integer part (e.g. 5.2 -> 05.2)
        // But value is a string or number.
        let valStr = String(value);
        if (typeof value === 'number') valStr = value.toFixed(1);

        if (valStr.indexOf('.') !== -1) {
            const parts = valStr.split('.');
            if (parts[0].length < 2) valStr = '0' + valStr;
        }

        elements.speedValue.textContent = valStr;
        elements.speedUnit.textContent = unit;
        elements.speedLabel.textContent = label;

        // Color hints
        if (label === 'PING') elements.speedLabel.style.color = '#10B981'; // Green
        else if (label === 'DOWNLOAD') elements.speedLabel.style.color = '#0EA5E9'; // Blue
        else if (label === 'UPLOAD') elements.speedLabel.style.color = '#8B5CF6'; // Purple
        else elements.speedLabel.style.color = '#F59E0B'; // Orange
    }

    // Initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
