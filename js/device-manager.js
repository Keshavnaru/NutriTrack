import {
    listDevices,
    approveDevice,
    revokeDevice
} from "./devices.js";

const $ = id => document.getElementById(id);

export async function renderDevices() {
    const container = $("device-list");

    container.textContent = "Loading devices...";

    try {
        const devices = await listDevices();

        container.replaceChildren();

        if (!devices.length) {
            container.textContent = "No sessions found.";
            return;
        }

        for (const device of devices) {
            const card = document.createElement("div");
            card.className = "device-card";

            const name = document.createElement("strong");
            name.textContent = device.label;

            const status = document.createElement("p");
            status.className = "device-status";
            status.textContent = device.status;

            const date = document.createElement("p");
            date.textContent =
                "Registered: " +
                new Date(device.created_at).toLocaleString();

            card.append(name, status, date);

            if (device.status === "pending") {
                const approve = document.createElement("button");
                approve.textContent = "Approve session";

                approve.onclick = async () => {
                    approve.disabled = true;

                    try {
                        await approveDevice(device.session_id);
                        await renderDevices();
                    } catch (error) {
                        alert(error.message);
                    } finally {
                        approve.disabled = false;
                    }
                };

                card.append(approve);
            }

            if (device.status !== "revoked") {
                const revoke = document.createElement("button");

                revoke.textContent =
                    device.status === "pending"
                        ? "Reject session"
                        : "Revoke access";

                revoke.className = "danger";

                revoke.onclick = async () => {
                    if (!confirm("Remove access for this session?")) {
                        return;
                    }

                    revoke.disabled = true;

                    try {
                        await revokeDevice(device.session_id);
                        await renderDevices();
                    } catch (error) {
                        alert(error.message);
                    } finally {
                        revoke.disabled = false;
                    }
                };

                card.append(revoke);
            }

            container.append(card);
        }
    } catch (error) {
        container.textContent = error.message;
    }
}