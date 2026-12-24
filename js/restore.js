
import { getSession } from "./auth.js";
import { isApproved } from "./devices.js";
import { loadJournal } from "./database.js";
import { supabase } from "./supabase.js";

import {
    MAX_BACKUP_SIZE,
    validateBackup,
    mergeJournal,
    createBackup
} from "./backup-utils.js";

const $ = id => document.getElementById(id);

const LEGACY_KEY = "nutritrack-v1";

let incoming = null;
let existing = null;
let previewUserId = null;
let busy = false;
let backupRequested = false;

function message(text, kind = "info") {
    $("restore-message").textContent = text;
    $("restore-message").dataset.kind = kind;
}

function updateImportButton() {
    $("confirm-import").disabled =
        busy ||
        !incoming ||
        !existing ||
        !backupRequested ||
        !$("backup-confirmed").checked;
}

function setBusy(value) {
    busy = value;

    [
        "backup-file",
        "preview-file",
        "scan-legacy",
        "restore-goals",
        "safety-backup",
        "backup-confirmed",
        "cancel-import"
    ].forEach(id => {
        $(id).disabled = value;
    });

    if (!value && incoming && !incoming.goals) {
        $("restore-goals").disabled = true;
    }

    updateImportButton();
}

function clearPreview() {
    incoming = null;
    existing = null;
    previewUserId = null;
    backupRequested = false;

    $("import-preview").hidden = true;

    $("backup-confirmed").checked = false;
    $("restore-goals").checked = false;

    updateImportButton();
}

async function requireAccess() {
    const session = await getSession();

    if (!session || !(await isApproved())) {
        clearPreview();

        $("restore-page").hidden = true;

        window.location.replace("login.html");

        throw new Error("Authorization required.");
    }

    return session;
}

function currentMerge() {
    return mergeJournal(
        existing,
        incoming,
        $("restore-goals").checked
    );
}

function renderPreview() {
    const result = currentMerge();
    const stats = result.statistics;

    $("existing-count").textContent =
        stats.existing;

    $("incoming-count").textContent =
        stats.incoming;

    $("added-count").textContent =
        stats.added;

    $("duplicate-count").textContent =
        stats.duplicates;

    $("conflict-count").textContent =
        stats.conflicts;

    $("confirm-import").textContent =
        `Confirm and import ${stats.added} entries`;

    if (incoming.goals) {
        $("backup-goals").textContent =
            `Backup targets: ${incoming.goals.cal} kcal` +
            ` · ${incoming.goals.pro} g protein`;
    } else {
        $("backup-goals").textContent =
            "No nutrition goals in this backup.";
    }

    $("restore-goals").disabled =
        busy || !incoming.goals;

    $("import-preview").hidden = false;

    updateImportButton();
}

async function preparePreview(raw, source) {
    const validated = validateBackup(raw);

    const session = await requireAccess();

    const cloudJournal = await loadJournal();

    const verifiedSession = await requireAccess();

    if (session.user.id !== verifiedSession.user.id) {
        throw new Error(
            "Account changed. Please retry."
        );
    }

    incoming = validated;
    existing = cloudJournal;
    previewUserId = session.user.id;

    backupRequested = false;

    $("backup-confirmed").checked = false;
    $("restore-goals").checked = false;

    $("source-name").textContent = source;

    renderPreview();

    message(
        "Backup validated. Review the import preview."
    );

    $("import-preview").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

async function previewFile() {
    if (busy) return;

    clearPreview();

    const file = $("backup-file").files[0];

    if (!file) {
        message(
            "Select a JSON backup file first.",
            "error"
        );
        return;
    }

    if (file.size > MAX_BACKUP_SIZE) {
        message(
            "Backup exceeds the 10 MB limit.",
            "error"
        );
        return;
    }

    setBusy(true);

    try {
        const text = await file.text();

        let raw;

        try {
            raw = JSON.parse(text);
        } catch {
            throw new Error(
                "The selected file is not valid JSON."
            );
        }

        await preparePreview(raw, file.name);

    } catch (error) {
        clearPreview();

        message(
            error.message || "Backup validation failed.",
            "error"
        );

    } finally {
        setBusy(false);
    }
}

async function scanLegacy() {
    if (busy) return;

    clearPreview();
    setBusy(true);

    $("legacy-message").textContent =
        "Searching this browser...";

    try {
        await requireAccess();

        const stored = localStorage.getItem(
            LEGACY_KEY
        );

        if (!stored) {
            $("legacy-message").textContent =
                "No original records found on this " +
                "browser origin. Export a JSON backup " +
                "from the original app instead.";

            return;
        }

        const size = new Blob([stored]).size;

        if (size > MAX_BACKUP_SIZE) {
            throw new Error(
                "Original records exceed the import limit."
            );
        }

        const raw = JSON.parse(stored);

        await preparePreview(
            raw,
            "NutriTrack 1.0 local records"
        );

        $("legacy-message").textContent =
            "Original records found. " +
            "Review the import preview below.";

    } catch (error) {
        clearPreview();

        $("legacy-message").textContent =
            "Unable to prepare original records.";

        message(
            error.message || "Migration scan failed.",
            "error"
        );

    } finally {
        setBusy(false);
    }
}

function downloadBackup(journal) {
    const content = JSON.stringify(
        createBackup(journal),
        null,
        2
    );

    const blob = new Blob(
        [content],
        { type: "application/json;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    const date = new Date()
        .toISOString()
        .slice(0, 10);

    link.href = url;

    link.download =
        `nutritrack-before-import-${date}.json`;

    document.body.append(link);

    link.click();
    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 30000);
}

async function safetyBackup() {
    if (busy || !existing) return;

    setBusy(true);

    try {
        const session = await requireAccess();

        if (session.user.id !== previewUserId) {
            clearPreview();

            throw new Error(
                "Account changed. Prepare a new preview."
            );
        }

        downloadBackup(existing);

        backupRequested = true;

        message(
            "Backup download requested. Verify the file " +
            "was saved before confirming."
        );

    } catch (error) {
        message(error.message, "error");

    } finally {
        setBusy(false);
    }
}

async function confirmImport() {
    if (
        busy ||
        !incoming ||
        !existing ||
        !backupRequested ||
        !$("backup-confirmed").checked
    ) {
        return;
    }

    const result = currentMerge();

    const goalsChanged =
        result.journal.goals.cal !== existing.goals.cal ||
        result.journal.goals.pro !== existing.goals.pro;

    if (
        result.statistics.added === 0 &&
        !goalsChanged
    ) {
        message(
            "No new records or goal changes to import."
        );

        return;
    }

    const confirmed = confirm(
        `Import ${result.statistics.added} new entries? ` +
        "Existing entries will be preserved."
    );

    if (!confirmed) return;

    setBusy(true);

    try {
        const session = await requireAccess();

        if (session.user.id !== previewUserId) {
            throw new Error(
                "Account changed. Prepare a new preview."
            );
        }

        const { error } = await supabase.rpc(
            "restore_journal",
            {
                expected_journal: existing,
                replacement_journal: result.journal
            }
        );

        if (error) throw error;

        const added = result.statistics.added;

        clearPreview();

        $("backup-file").value = "";

        message(
            `Import completed. ${added} new entries added. ` +
            "Original local records were not deleted."
        );

    } catch (error) {
        clearPreview();

        message(
            (error.message || "Import failed.") +
            " Prepare a new preview before retrying.",
            "error"
        );

    } finally {
        setBusy(false);
    }
}

$("preview-file").onclick = previewFile;

$("scan-legacy").onclick = scanLegacy;

$("safety-backup").onclick = safetyBackup;

$("confirm-import").onclick = confirmImport;

$("backup-confirmed").onchange =
    updateImportButton;

$("restore-goals").onchange = () => {
    if (incoming && existing) {
        renderPreview();
    }
};

$("backup-file").onchange = () => {
    clearPreview();
    message("");
};

$("cancel-import").onclick = () => {
    clearPreview();

    $("backup-file").value = "";

    message("Import cancelled.");
};

async function initialize() {
    setBusy(true);

    try {
        const session = await requireAccess();

        $("restore-account").textContent =
            `Importing into: ${session.user.email || "Your account"}`;

        $("restore-page").hidden = false;

        $("status").textContent = "";

    } catch (error) {
        $("restore-page").hidden = true;

        $("status").textContent = error.message;

    } finally {
        setBusy(false);
    }
}

window.addEventListener("focus", async () => {
    if (busy) return;

    try {
        const session = await requireAccess();

        if (
            previewUserId &&
            session.user.id !== previewUserId
        ) {
            clearPreview();

            message(
                "Account changed. Prepare a new preview.",
                "error"
            );
        }

        $("restore-account").textContent =
            `Importing into: ${session.user.email || "Your account"}`;

    } catch {
        clearPreview();
        $("restore-page").hidden = true;
    }
});

initialize();
