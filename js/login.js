import {
    register,
    login,
    logout,
    getSession
} from "./auth.js";

import { requestDevice } from "./devices.js";
import { renderDevices } from "./device-manager.js";

const $ = id => document.getElementById(id);

let registrationMode = false;

function message(text) {
    $("message").textContent = text;
}

function setBusy(busy) {
    $("submit").disabled = busy;
    $("toggle").disabled = busy;
    $("refresh").disabled = busy;
    $("logout").disabled = busy;
    $("refresh-devices").disabled = busy;
}

async function checkDevice() {
    $("device-panel").hidden = true;
    $("device-list").replaceChildren();

    const session = await getSession();

    $("auth-form").hidden = Boolean(session);
    $("toggle").hidden = Boolean(session);
    $("logout").hidden = !session;
    $("refresh").hidden = true;

    if (!session) {
        $("heading").textContent = registrationMode
            ? "Create your account"
            : "Welcome back";

        return;
    }

    $("heading").textContent = "Session verification";

    const label = navigator.userAgent.slice(0, 100);
    const status = await requestDevice(label);

    if (status === "approved") {
        $("heading").textContent = "Access approved";

        message("Your session is authorized.");

        $("device-panel").hidden = false;

        await renderDevices();

    } else if (status === "pending") {
        $("heading").textContent = "Approval required";

        message(
            "Approve this session from an existing " +
            "authorized session before accessing your journal."
        );

        $("refresh").hidden = false;

    } else {
        $("heading").textContent = "Access denied";

        message("This session has been revoked.");
    }
}

$("toggle").onclick = () => {
    registrationMode = !registrationMode;

    $("heading").textContent = registrationMode
        ? "Create your account"
        : "Welcome back";

    $("submit").textContent = registrationMode
        ? "Create account"
        : "Sign in";

    $("toggle").textContent = registrationMode
        ? "Already have an account? Sign in"
        : "Create an account";

    $("password").minLength = registrationMode ? 12 : 0;

    $("password").autocomplete = registrationMode
        ? "new-password"
        : "current-password";

    message("");
};

$("auth-form").onsubmit = async event => {
    event.preventDefault();

    const email = $("email").value.trim();
    const password = $("password").value;

    setBusy(true);

    try {
        if (registrationMode) {
            const result = await register(email, password);

            if (result.session) {
                await checkDevice();
            } else {
                message(
                    "Check your email for account confirmation."
                );
            }
        } else {
            await login(email, password);
            await checkDevice();
        }

    } catch (error) {
        message(error.message);

    } finally {
        $("password").value = "";
        setBusy(false);
    }
};

$("refresh").onclick = async () => {
    setBusy(true);

    try {
        await checkDevice();

    } catch (error) {
        message(error.message);

    } finally {
        setBusy(false);
    }
};

$("logout").onclick = async () => {
    if (!confirm(
        "Signing out may require approval from another " +
        "authorized session. Continue?"
    )) {
        return;
    }

    setBusy(true);

    try {
        await logout();
        await checkDevice();

        message("Signed out successfully.");

    } catch (error) {
        message(error.message);

    } finally {
        setBusy(false);
    }
};

$("refresh-devices").onclick = async () => {
    setBusy(true);

    try {
        await checkDevice();

    } catch (error) {
        message(error.message);

    } finally {
        setBusy(false);
    }
};

async function initialize() {
    setBusy(true);

    try {
        await checkDevice();

    } catch (error) {
        message(error.message);

    } finally {
        setBusy(false);
    }
}

initialize();