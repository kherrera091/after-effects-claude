/**
 * CSInterface.js - Minimal shim for Adobe CEP (Common Extensibility Platform)
 *
 * This is a lightweight replacement for Adobe's full CSInterface library.
 * It provides the essential bridge between CEP panel JavaScript and
 * ExtendScript running in Adobe host applications (After Effects, etc.).
 *
 * Based on the Adobe CEP CSInterface API.
 */

/* eslint-disable no-unused-vars */

/**
 * Enum for system path types, used with CSInterface.getSystemPath().
 */
var SystemPath = {
    USER_DATA: "userData",
    COMMON_FILES: "commonFiles",
    MY_DOCUMENTS: "myDocuments",
    APPLICATION: "application",
    EXTENSION: "extension",
    HOST_APPLICATION: "hostApplication"
};

/**
 * Enum for CEP color types.
 */
var ColorType = {
    RGB: "rgb",
    GRADIENT: "gradient",
    NONE: "none"
};

/**
 * CSEvent - event object for communication between extensions and host app.
 */
function CSEvent(type, scope, appId, extensionId) {
    this.type = type;
    this.scope = scope || "APPLICATION";
    this.appId = appId || "";
    this.extensionId = extensionId || "";
    this.data = "";
}

/**
 * CSInterface - the main class that provides the bridge between
 * the CEP panel's JavaScript and the host application's ExtendScript engine.
 */
function CSInterface() {
    // Internal reference to Adobe's native CEP interface
    this._cep = (typeof window !== "undefined" && window.__adobe_cep__) || null;
}

/**
 * Evaluates an ExtendScript expression in the host application.
 *
 * @param {string} script   The ExtendScript code to evaluate.
 * @param {function} [callback]  Optional callback receiving the result string.
 */
CSInterface.prototype.evalScript = function (script, callback) {
    if (this._cep && typeof this._cep.evalScript === "function") {
        var result = this._cep.evalScript(script);
        if (typeof callback === "function") {
            callback(result);
        }
    } else {
        console.warn("CSInterface.evalScript: __adobe_cep__ is not available.");
        if (typeof callback === "function") {
            callback("EvalScript error: __adobe_cep__ not available");
        }
    }
};

/**
 * Returns a well-known system or application path.
 *
 * @param {string} pathType  One of the SystemPath enum values.
 * @returns {string} The requested path.
 */
CSInterface.prototype.getSystemPath = function (pathType) {
    if (this._cep && typeof this._cep.getSystemPath === "function") {
        return this._cep.getSystemPath(pathType);
    }
    console.warn("CSInterface.getSystemPath: __adobe_cep__ is not available.");
    return "";
};

/**
 * Registers an event listener for a CEP event.
 *
 * @param {string} type       The event type to listen for.
 * @param {function} listener The callback function.
 * @param {object} [obj]      Optional context object for the listener.
 */
CSInterface.prototype.addEventListener = function (type, listener, obj) {
    if (this._cep && typeof this._cep.addEventListener === "function") {
        this._cep.addEventListener(type, listener, obj);
    }
};

/**
 * Removes a previously registered event listener.
 *
 * @param {string} type       The event type.
 * @param {function} listener The callback function to remove.
 * @param {object} [obj]      Optional context object.
 */
CSInterface.prototype.removeEventListener = function (type, listener, obj) {
    if (this._cep && typeof this._cep.removeEventListener === "function") {
        this._cep.removeEventListener(type, listener, obj);
    }
};

/**
 * Dispatches a CEP event.
 *
 * @param {CSEvent} event  The event object to dispatch.
 */
CSInterface.prototype.dispatchEvent = function (event) {
    if (this._cep && typeof this._cep.dispatchEvent === "function") {
        this._cep.dispatchEvent(event);
    }
};

/**
 * Returns the unique identifier of the host application.
 *
 * @returns {string} The application ID (e.g. "AEFT" for After Effects).
 */
CSInterface.prototype.getApplicationID = function () {
    if (this._cep && typeof this._cep.getApplicationID === "function") {
        return this._cep.getApplicationID();
    }
    return "";
};

/**
 * Returns information about the host environment.
 *
 * @returns {object|null} Host environment info or null.
 */
CSInterface.prototype.getHostEnvironment = function () {
    if (this._cep && typeof this._cep.getHostEnvironment === "function") {
        var env = this._cep.getHostEnvironment();
        return (typeof env === "string") ? JSON.parse(env) : env;
    }
    return null;
};

/**
 * Retrieves the extension's own ID.
 *
 * @returns {string} The extension ID.
 */
CSInterface.prototype.getExtensionID = function () {
    if (this._cep && typeof this._cep.getExtensionId === "function") {
        return this._cep.getExtensionId();
    }
    return "";
};

/**
 * Closes this extension panel.
 */
CSInterface.prototype.closeExtension = function () {
    if (this._cep && typeof this._cep.closeExtension === "function") {
        this._cep.closeExtension();
    }
};

/**
 * Opens a URL in the default system browser.
 *
 * @param {string} url  The URL to open.
 */
CSInterface.prototype.openURLInDefaultBrowser = function (url) {
    if (this._cep && typeof this._cep.invokeSync === "function") {
        this._cep.invokeSync("openURLInDefaultBrowser", url);
    }
};
