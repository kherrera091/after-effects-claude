/**
 * Panel JavaScript for the AE Claude Bridge CEP extension.
 * Initializes the bridge and starts polling for commands.
 */

(function () {
    var csInterface = new CSInterface();
    var pollInterval = null;
    var totalProcessed = 0;
    var totalErrors = 0;

    function updateStatus(message) {
        var statusEl = document.getElementById("status");
        if (statusEl) statusEl.textContent = message;
    }

    function updateStats() {
        var statsEl = document.getElementById("stats");
        if (statsEl) {
            statsEl.textContent = "Processed: " + totalProcessed + " | Errors: " + totalErrors;
        }
    }

    function log(message) {
        var logEl = document.getElementById("log");
        if (logEl) {
            var time = new Date().toLocaleTimeString();
            logEl.textContent = "[" + time + "] " + message + "\n" + logEl.textContent;
            // Keep log trimmed
            if (logEl.textContent.length > 2000) {
                logEl.textContent = logEl.textContent.substring(0, 2000);
            }
        }
    }

    // Initialize the bridge
    csInterface.evalScript("initializeBridge()", function (result) {
        try {
            var data = JSON.parse(result);
            if (data.success) {
                updateStatus("Connected");
                log("Bridge initialized: " + data.path);
                startPolling();
            } else {
                updateStatus("Error");
                log("Init failed: " + JSON.stringify(data));
            }
        } catch (e) {
            updateStatus("Error");
            log("Init parse error: " + e.toString());
        }
    });

    function startPolling() {
        if (pollInterval) clearInterval(pollInterval);

        pollInterval = setInterval(function () {
            csInterface.evalScript("processCommands()", function (result) {
                try {
                    var data = JSON.parse(result);
                    if (data.processed > 0) {
                        totalProcessed += data.processed;
                        log("Processed " + data.processed + " command(s)");
                        updateStats();
                    }
                    if (data.errors > 0) {
                        totalErrors += data.errors;
                        log("Errors: " + data.errors);
                        updateStats();
                    }
                } catch (e) {
                    // Silent - don't flood log with parse errors
                }
            });
        }, 500); // Poll every 500ms
    }

    // Expose for manual trigger
    window.processNow = function () {
        csInterface.evalScript("processCommands()", function (result) {
            try {
                var data = JSON.parse(result);
                log("Manual process: " + data.processed + " commands");
                totalProcessed += data.processed;
                totalErrors += data.errors;
                updateStats();
            } catch (e) {
                log("Error: " + e.toString());
            }
        });
    };
})();
