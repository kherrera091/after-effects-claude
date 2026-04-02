/**
 * ExtendScript backend for the AE Claude Bridge CEP extension.
 * Runs inside After Effects' ExtendScript engine (ES3).
 *
 * Polls ~/Documents/ae-mcp-commands/ for .command.json files,
 * evaluates the script, and writes .response.json files.
 */

// Get the commands directory path
function getCommandsFolder() {
    var userHome = Folder("~").fsName;
    var commandsPath = userHome + "/Documents/ae-mcp-commands";
    var folder = new Folder(commandsPath);
    if (!folder.exists) {
        folder.create();
    }
    return folder;
}

// Initialize the bridge
function initializeBridge() {
    var folder = getCommandsFolder();
    return JSON.stringify({
        success: true,
        path: folder.fsName
    });
}

// Process any pending commands
function processCommands() {
    var folder = getCommandsFolder();
    var commandFiles = folder.getFiles("*.command.json");
    var processed = 0;
    var errors = 0;

    for (var i = 0; i < commandFiles.length; i++) {
        var commandFile = commandFiles[i];
        var responseFile = null;

        try {
            // Read command file
            commandFile.open("r");
            var content = commandFile.read();
            commandFile.close();

            // Parse command
            var command = JSON.parse(content);
            var commandId = command.id;
            var script = command.script;

            // Execute the script
            var scriptResult = null;
            try {
                scriptResult = eval(script);
            } catch (evalError) {
                scriptResult = JSON.stringify({
                    success: false,
                    error: "Script execution error: " + evalError.toString()
                });
            }

            // Parse the result (script should return JSON string)
            var response;
            if (typeof scriptResult === "string") {
                try {
                    response = JSON.parse(scriptResult);
                } catch (parseErr) {
                    response = { success: true, data: scriptResult };
                }
            } else if (scriptResult === undefined || scriptResult === null) {
                response = { success: true, data: null };
            } else {
                response = { success: true, data: scriptResult };
            }

            // Write response file
            var responsePath = folder.fsName + "/" + commandId + ".response.json";
            responseFile = new File(responsePath);
            responseFile.open("w");
            responseFile.write(JSON.stringify(response));
            responseFile.close();

            // Remove the command file
            commandFile.remove();
            processed++;

        } catch (e) {
            errors++;

            // Try to write error response
            try {
                if (commandFile) {
                    var errContent = commandFile.open("r") ? commandFile.read() : "";
                    commandFile.close();
                    var errCommand = JSON.parse(errContent);
                    var errResponsePath = folder.fsName + "/" + errCommand.id + ".response.json";
                    var errFile = new File(errResponsePath);
                    errFile.open("w");
                    errFile.write(JSON.stringify({
                        success: false,
                        error: "Bridge error: " + e.toString()
                    }));
                    errFile.close();
                    commandFile.remove();
                }
            } catch (innerErr) {
                // Last resort: just remove the command file to prevent infinite loops
                try { commandFile.remove(); } catch (rmErr) {}
            }
        }
    }

    return JSON.stringify({
        processed: processed,
        errors: errors,
        pending: 0
    });
}
