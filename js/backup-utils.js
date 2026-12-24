
/* NutriTrack — Backup Validation and Migration */

export const MAX_BACKUP_SIZE = 10 * 1024 * 1024;
export const MAX_ENTRIES = 50000;

function validNumber(value, maximum) {
    return typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= maximum;
}

function validDate(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

export function validateBackup(raw) {
    if (
        !raw ||
        typeof raw !== "object" ||
        Array.isArray(raw)
    ) {
        throw new Error("Invalid backup format.");
    }

    if (
        raw.application !== undefined &&
        raw.application !== "NutriTrack"
    ) {
        throw new Error(
            "This is not a NutriTrack backup."
        );
    }

    if (
        raw.backupVersion !== undefined &&
        raw.backupVersion !== 1
    ) {
        throw new Error(
            "Unsupported backup version."
        );
    }

    if (!Array.isArray(raw.items)) {
        throw new Error(
            "Backup does not contain food records."
        );
    }

    if (raw.items.length > MAX_ENTRIES) {
        throw new Error(
            "Backup contains too many entries."
        );
    }

    const items = raw.items.map((item, index) => {
        const position = index + 1;

        if (!item || typeof item !== "object") {
            throw new Error(
                `Invalid food entry ${position}.`
            );
        }

        if (!validDate(item.date)) {
            throw new Error(
                `Invalid date in entry ${position}.`
            );
        }

        if (
            typeof item.name !== "string" ||
            !item.name.trim() ||
            item.name.trim().length > 150
        ) {
            throw new Error(
                `Invalid food name in entry ${position}.`
            );
        }

        if (!validNumber(item.cal, 100000)) {
            throw new Error(
                `Invalid calories in entry ${position}.`
            );
        }

        if (!validNumber(item.pro, 10000)) {
            throw new Error(
                `Invalid protein in entry ${position}.`
            );
        }

        const id = (
            typeof item.id === "string" ||
            typeof item.id === "number"
        )
            ? String(item.id).trim()
            : "";

        if (id.length > 200) {
            throw new Error(
                `Invalid identifier in entry ${position}.`
            );
        }

        return {
            id: id || null,
            date: item.date,
            name: item.name.trim(),
            cal: item.cal,
            pro: item.pro
        };
    });

    let goals = null;

    if (raw.goals !== undefined) {
        if (
            !raw.goals ||
            !validNumber(raw.goals.cal, 100000) ||
            !validNumber(raw.goals.pro, 10000)
        ) {
            throw new Error(
                "Invalid nutrition goals in backup."
            );
        }

        goals = {
            cal: raw.goals.cal,
            pro: raw.goals.pro
        };
    }

    return {
        items,
        goals
    };
}

export function fingerprint(item) {
    return JSON.stringify([
        item.date,
        item.name.trim().toLowerCase(),
        Number(item.cal),
        Number(item.pro)
    ]);
}

export function mergeJournal(
    existing,
    incoming,
    restoreGoals = false
) {
    if (
        !existing ||
        !Array.isArray(existing.items) ||
        !existing.goals
    ) {
        throw new Error(
            "Existing journal is invalid."
        );
    }

    const items = existing.items.map(
        item => ({ ...item })
    );

    const knownIds = new Map();
    const knownFingerprints = new Set();

    for (const item of items) {
        if (item.id !== undefined) {
            knownIds.set(String(item.id), item);
        }

        knownFingerprints.add(
            fingerprint(item)
        );
    }

    let added = 0;
    let duplicates = 0;
    let conflicts = 0;

    for (const item of incoming.items) {
        const key = fingerprint(item);

        if (item.id && knownIds.has(item.id)) {
            const original = knownIds.get(item.id);

            if (fingerprint(original) === key) {
                duplicates++;
            } else {
                conflicts++;
            }

            continue;
        }

        // Content matching is used for records
        // without a stable identifier.

        if (
            !item.id &&
            knownFingerprints.has(key)
        ) {
            duplicates++;
            continue;
        }

        const newItem = {
            ...item,
            id: item.id || crypto.randomUUID()
        };

        items.push(newItem);

        knownIds.set(newItem.id, newItem);
        knownFingerprints.add(key);

        added++;
    }

    if (items.length > MAX_ENTRIES) {
        throw new Error(
            "Combined journal exceeds the entry limit."
        );
    }

    const goals =
        restoreGoals && incoming.goals
            ? { ...incoming.goals }
            : { ...existing.goals };

    return {
        journal: {
            ...existing,
            items,
            goals
        },

        statistics: {
            existing: existing.items.length,
            incoming: incoming.items.length,
            added,
            duplicates,
            conflicts,
            removed: 0
        }
    };
}

export function createBackup(journal) {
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
