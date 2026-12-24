
import { getSession } from "./auth.js";
import { isApproved } from "./devices.js";
import { loadJournal } from "./database.js";

const $ = id => document.getElementById(id);

let busy = false;

function localDate(date = new Date()) {
    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function formatNumber(value) {
    return Number(value).toLocaleString(
        undefined,
        { maximumFractionDigits: 1 }
    );
}

function message(text, kind = "info") {
    $("data-message").textContent = text;
    $("data-message").dataset.kind = kind;
}

function setBusy(value) {
    busy = value;

    [
        "export-csv",
        "export-json",
        "refresh-data",
        "export-period"
    ].forEach(id => {
        $(id).disabled = value;
    });
}

async function requireAccess() {
    const session = await getSession();

    if (!session || !(await isApproved())) {
        $("data-page").hidden = true;

        window.location.replace("login.html");

        return false;
    }

    return true;
}

async function getAuthorizedJournal() {
    if (!(await requireAccess())) {
        throw new Error("Authorization required.");
    }

    const journal = await loadJournal();

    if (
        !journal ||
        !Array.isArray(journal.items) ||
        !journal.goals
    ) {
        throw new Error(
            "Invalid journal data."
        );
    }

    return journal;
}

function renderSummary(journal) {
    const dates = new Set(
        journal.items.map(item => item.date)
    );

    $("entry-total").textContent =
        formatNumber(journal.items.length);

    $("day-total").textContent =
        formatNumber(dates.size);

    $("calorie-target").textContent =
        `${formatNumber(journal.goals.cal)} kcal`;

    $("protein-target").textContent =
        `${formatNumber(journal.goals.pro)} g`;
}

function filterRecords(items, period) {
    if (period === "all") {
        return [...items];
    }

    const days = Number(period);

    if (![7, 30, 180, 365].includes(days)) {
        throw new Error("Invalid export period.");
    }

    const today = new Date();

    const start = new Date(today);

    start.setDate(
        start.getDate() - days + 1
    );

    const firstDate = localDate(start);
    const lastDate = localDate(today);

    return items.filter(item =>
        item.date >= firstDate &&
        item.date <= lastDate
    );
}

// Escape CSV fields and reduce spreadsheet
// formula-injection risks from user-entered text.

function csvField(value) {
    let text = String(value ?? "");

    if (
        /^[\s\uFEFF]*[=+\-@]/u.test(text) ||
        /^[\t\r\n]/u.test(text)
    ) {
        text = "'" + text;
    }

    return `"${text.replace(/"/g, '""')}"`;
}

function buildCSV(items) {
    const rows = [
        [
            "Date",
            "Food",
            "Calories (kcal)",
            "Protein (g)"
        ]
    ];

    const sorted = [...items].sort(
        (a, b) =>
            String(a.date).localeCompare(
                String(b.date)
            )
    );

    for (const item of sorted) {
        rows.push([
            item.date,
            item.name,
            item.cal,
            item.pro
        ]);
    }

    return "\uFEFF" + rows.map(row =>
        row.map(csvField).join(",")
    ).join("\r\n");
}

function buildBackup(journal) {
    return {
        application: "NutriTrack",
        backupVersion: 1,
        exportedAt: new Date().toISOString(),

        items: journal.items.map(item => ({
            id: item.id,
            date: item.date,
            name: item.name,
            cal: item.cal,
            pro: item.pro
        })),

        goals: {
            cal: journal.goals.cal,
            pro: journal.goals.pro
        }
    };
}

function downloadFile(content, filename, type) {
    const blob = new Blob(
        [content],
        { type }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.append(link);

    link.click();
    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 30000);
}

async function exportCSV() {
    if (busy) return;

    setBusy(true);
    message("Preparing your CSV export...");

    try {
        const journal =
            await getAuthorizedJournal();

        const period = $("export-period").value;

        const records = filterRecords(
            journal.items,
            period
        );

        if (!records.length) {
            message(
                "No records exist for this period."
            );
            return;
        }

        const csv = buildCSV(records);

        if (!(await requireAccess())) return;

        downloadFile(
            csv,
            `nutritrack-${period}-${localDate()}.csv`,
            "text/csv;charset=utf-8"
        );

        renderSummary(journal);

        message(
            `Download requested for ${records.length} food entries.`
        );

    } catch (error) {
        message(
            error.message || "CSV export failed.",
            "error"
        );

    } finally {
        setBusy(false);
    }
}

async function exportJSON() {
    if (busy) return;

    setBusy(true);
    message("Preparing your backup...");

    try {
        const journal =
            await getAuthorizedJournal();

        const backup = buildBackup(journal);

        const content = JSON.stringify(
            backup,
            null,
            2
        );

        if (!(await requireAccess())) return;

        downloadFile(
            content,
            `nutritrack-backup-${localDate()}.json`,
            "application/json;charset=utf-8"
        );

        renderSummary(journal);

        message("JSON backup download requested.");

    } catch (error) {
        message(
            error.message || "Backup failed.",
            "error"
        );

    } finally {
        setBusy(false);
    }
}

async function refreshData() {
    if (busy) return;

    setBusy(true);

    $("data-page").hidden = true;

    $("status").textContent =
        "Loading your nutrition records...";

    try {
        const journal =
            await getAuthorizedJournal();

        renderSummary(journal);

        $("data-page").hidden = false;

        $("status").textContent = "";

        message("");

    } catch (error) {
        $("data-page").hidden = true;

        $("status").textContent =
            error.message ||
            "Unable to load your records.";

    } finally {
        setBusy(false);
    }
}

$("export-csv").onclick = exportCSV;

$("export-json").onclick = exportJSON;

$("refresh-data").onclick = refreshData;

window.addEventListener(
    "focus",
    refreshData
);

refreshData();
