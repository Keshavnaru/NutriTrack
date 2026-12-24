
import {
    register,
    login,
    logout,
    getSession
} from "./auth.js";

import { requestDevice } from "./devices.js";

import {
    renderDevices
} from "./device-manager.js";

const $ = id => document.getElementById(id);

let registrationMode = false;
let busy = false;

function message(text, kind = "info") {
    $("message").textContent = text;
    $("message").dataset.kind = kind;
}

function setBusy(value) {
    busy = value;

    document.querySelectorAll(
        ".auth-card button, .auth-card input"
    ).forEach(element => {
        element.disabled = value;
    });

    $("submit").textContent = value
        ? "Please wait..."
        : registrationMode
            ? "Create account"
            : "Sign in";
}

function hidePassword() {
    $("password").type = "password";

    $("show-password").textContent = "Show";

    $("show-password").setAttribute(
        "aria-pressed",
        "false"
    );
}

function updateAuthMode() {
    $("heading").textContent = registrationMode
        ? "Start your journey"
        : "Welcome back";

    $("auth-description").textContent =
        registrationMode
            ? "Create your free NutriTrack account."
            : "Sign in to your personal nutrition space.";

    $("submit").textContent = registrationMode
        ? "Create account"
        : "Sign in";

    $("toggle").textContent = registrationMode
        ? "Already registered? Sign in"
        : "New here? Create an account";

    $("password").minLength =
        registrationMode ? 12 : 0;

    $("password").autocomplete =
        registrationMode
            ? "new-password"
            : "current-password";

    $("password-hint").hidden =
        !registrationMode;

    $("password").value = "";

    hidePassword();
}

function hideProtectedControls() {
    $("device-panel").hidden = true;

    $("device-list").replaceChildren();

    $("open-dashboard").hidden = true;

    $("refresh").hidden = true;
}

async function checkDevice() {
    hideProtectedControls();

    const session = await getSession();

    $("auth-form").hidden = Boolean(session);

    $("toggle").hidden = Boolean(session);

    $("logout").hidden = !session;

    if (!session) {
        updateAuthMode();
        return;
    }

    $("heading").textContent =
        "Session verification";

    $("auth-description").textContent =
        "Checking your session authorization.";

    const label = navigator.userAgent.slice(0, 100);

    const status = await requestDevice(label);

    if (status === "approved") {

        $("heading").textContent =
            "Access approved";

        $("auth-description").textContent =
            "Your session is authorized.";

        $("open-dashboard").hidden = false;

        $("device-panel").hidden = false;

        message("");

        await renderDevices();

    } else if (status === "pending") {

        $("heading").textContent =
            "Approval required";

        $("auth-description").textContent =
            "This is a new browser session.";

        message(
            "Approve this session from an existing " +
            "authorized browser, then check its status."
        );

        $("refresh").hidden = false;

    } else if (status === "revoked") {

        $("heading").textContent =
            "Access denied";

        $("auth-description").textContent =
            "This session has been revoked.";

        message(
            "This session cannot access your journal.",
            "error"
        );

    } else {

        throw new Error(
            "Unable to verify session authorization."
        );
    }
}

$("show-password").onclick = () => {
    const password = $("password");

    const visible =
        password.type === "password";

    password.type = visible
        ? "text"
        : "password";

    $("show-password").textContent =
        visible ? "Hide" : "Show";

    $("show-password").setAttribute(
        "aria-pressed",
        String(visible)
    );
};

$("toggle").onclick = () => {
    if (busy) return;

    registrationMode = !registrationMode;

    updateAuthMode();

    message("");
};

$("auth-form").onsubmit = async event => {
    event.preventDefault();

    if (busy) return;

    const email = $("email").value.trim();

    const password = $("password").value;

    if (!email || !password) {
        message(
            "Enter your email and password.",
            "error"
        );

        return;
    }

    if (registrationMode && password.length < 12) {
        message(
            "Use at least 12 characters.",
            "error"
        );

        return;
    }

    setBusy(true);

    message("");

    try {

        if (registrationMode) {

            const result = await register(
                email,
                password
            );

            if (result.session) {

                await checkDevice();

            } else {

                message(
                    "If registration was successful, " +
                    "check your email for confirmation."
                );

            }

        } else {

            await login(email, password);

            await checkDevice();
        }

    } catch (error) {

        message(
            error.message || "Authentication failed.",
            "error"
        );

    } finally {

        $("password").value = "";

        hidePassword();

        setBusy(false);
    }
};

async function refreshAuthorization() {
    if (busy) return;

    setBusy(true);

    try {

        await checkDevice();

    } catch (error) {

        hideProtectedControls();

        $("refresh").hidden = false;

        message(
            error.message ||
            "Unable to verify authorization.",
            "error"
        );

    } finally {

        setBusy(false);
    }
}

$("refresh").onclick = refreshAuthorization;

$("refresh-devices").onclick =
    refreshAuthorization;

$("logout").onclick = async () => {
    if (busy) return;

    const confirmed = confirm(
        "Signing out may require approval from " +
        "another authorized session. Do not sign " +
        "out of your last authorized browser. Continue?"
    );

    if (!confirmed) return;

    setBusy(true);

    try {

        await logout();

        registrationMode = false;

        await checkDevice();

        message("Signed out successfully.");

    } catch (error) {

        message(
            error.message || "Unable to sign out.",
            "error"
        );

    } finally {

        setBusy(false);
    }
};

window.addEventListener("focus", () => {
    if (!$("logout").hidden && !busy) {
        refreshAuthorization();
    }
});

refreshAuthorization();
