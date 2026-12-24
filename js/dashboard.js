
import { getSession } from "./auth.js";
import { isApproved } from "./devices.js";
import {
    loadJournal,
    saveJournal
} from "./database.js";

const $ = id => document.getElementById(id);

let journal = {
    items: [],
    goals: { cal: 0, pro: 0 }
};

let editingId = null;
let busy = false;
let statusTimer;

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

function message(text, temporary = true) {
    clearTimeout(statusTimer);

    $("status").textContent = text;

    if (temporary) {
        statusTimer = setTimeout(() => {
            $("status").textContent = "";
        }, 4000);
    }
}

function setBusy(value) {
    busy = value;

    document.querySelectorAll(
        "#dashboard button, #dashboard input"
    ).forEach(element => {
        element.disabled = value;
    });
}

function validNumber(value, maximum) {
    return Number.isFinite(value) &&
        value >= 0 &&
        value <= maximum;
}

function calculateStreak() {
    const trackedDates = new Set(
        journal.items.map(item => item.date)
    );

    const date = new Date();

    date.setHours(12, 0, 0, 0);

    // Today's absence does not break yesterday's streak.
    if (!trackedDates.has(localDate(date))) {
        date.setDate(date.getDate() - 1);
    }

    let streak = 0;

    while (trackedDates.has(localDate(date))) {
        streak++;
        date.setDate(date.getDate() - 1);
    }

    return streak;
}

function resetForm() {
    editingId = null;

    $("food-form").reset();

    $("form-title").textContent = "Log your food";
    $("save-food").textContent = "+ Add food";
    $("cancel-edit").hidden = true;
}

function editFood(item) {
    if (busy) return;

    editingId = item.id;

    $("food-name").value = item.name;
    $("calories").value = item.cal;
    $("protein").value = item.pro;

    $("form-title").textContent = "Edit food";
    $("save-food").textContent = "Save changes";
    $("cancel-edit").hidden = false;

    $("log-food").scrollIntoView({
        block: "start"
    });

    $("food-name").focus();
}

function renderFoodList(items) {
    const container = $("food-list");

    container.replaceChildren();

    $("entry-count").textContent =
        `${items.length} ${items.length === 1
            ? "entry" : "entries"}`;

    if (!items.length) {
        const empty = document.createElement("p");

        empty.className = "muted";
        empty.textContent =
            "No food logged for this date yet.";

        container.append(empty);
        return;
    }

    for (const item of items) {
        const card = document.createElement("article");

        card.className = "food-item";

        const name = document.createElement("strong");

        name.textContent = item.name;

        const details = document.createElement("p");

        details.className = "muted";

        details.textContent =
            `${formatNumber(item.cal)} kcal · ` +
            `${formatNumber(item.pro)} g protein`;

        const actions = document.createElement("div");

        actions.className = "food-actions";

        const edit = document.createElement("button");

        edit.type = "button";
        edit.className = "secondary";
        edit.textContent = "Edit";

        edit.onclick = () => editFood(item);

        const remove = document.createElement("button");

        remove.type = "button";
        remove.className = "delete-button";
        remove.textContent = "Delete";

        remove.onclick = async () => {
            if (busy) return;

            if (!confirm(`Delete ${item.name}?`)) {
                return;
            }

            await updateJournal(next => {
                next.items = next.items.filter(
                    entry => entry.id !== item.id
                );
            }, "Food entry deleted.");
        };

        actions.append(edit, remove);
        card.append(name, details, actions);

        container.append(card);
    }
}

function render() {
    const selectedDate = $("date").value;

    const items = journal.items.filter(
        item => item.date === selectedDate
    );

    const calories = items.reduce(
        (total, item) => total + Number(item.cal),
        0
    );

    const protein = items.reduce(
        (total, item) => total + Number(item.pro),
        0
    );

    const calorieGoal = Number(journal.goals.cal);
    const proteinGoal = Number(journal.goals.pro);

    const caloriePercent = calorieGoal > 0
        ? calories / calorieGoal * 100
        : 0;

    const proteinPercent = proteinGoal > 0
        ? protein / proteinGoal * 100
        : 0;

    $("calorie-total").textContent =
        formatNumber(calories);

    $("protein-total").textContent =
        `${formatNumber(protein)} g`;

    $("calorie-remaining").textContent =
        calorieGoal > 0
            ? formatNumber(
                Math.max(0, calorieGoal - calories)
            )
            : "—";

    $("calorie-goal").textContent =
        calorieGoal > 0
            ? `Daily target: ${formatNumber(calorieGoal)} kcal`
            : "Set your daily calorie goal";

    $("protein-goal").textContent =
        proteinGoal > 0
            ? `Target: ${formatNumber(proteinGoal)} g`
            : "Set your daily protein goal";

    $("protein-remaining").textContent =
        proteinGoal > 0
            ? `${formatNumber(
                Math.max(0, proteinGoal - protein)
            )} g remaining`
            : "";

    $("calorie-percent").textContent =
        calorieGoal > 0
            ? `${Math.round(caloriePercent)}%`
            : "—";

    $("calorie-progress").value =
        Math.min(100, caloriePercent);

    $("protein-progress").value =
        Math.min(100, proteinPercent);

    $("calorie-ring-fill").setAttribute(
        "stroke-dasharray",
        `${Math.min(100, caloriePercent)} 100`
    );

    const streak = calculateStreak();

    $("logging-streak").textContent =
        `${streak} ${streak === 1 ? "day" : "days"}`;

    $("goal-calories").value = calorieGoal;
    $("goal-protein").value = proteinGoal;

    renderFoodList(items);
}

async function requireAccess() {
    const session = await getSession();

    if (!session || !(await isApproved())) {
        $("dashboard").hidden = true;

        $("food-list").replaceChildren();

        journal = {
            items: [],
            goals: { cal: 0, pro: 0 }
        };

        window.location.replace("login.html");

        return null;
    }

    return session;
}

async function updateJournal(change, successMessage) {
    if (busy) return;

    setBusy(true);

    try {
        if (!(await requireAccess())) return;

        const latest = await loadJournal();

        const next = structuredClone(latest);

        change(next);

        await saveJournal(next);

        journal = next;

        resetForm();
        render();

        message(successMessage);

    } catch (error) {
        message(
            error.message || "Unable to save changes.",
            false
        );

    } finally {
        setBusy(false);
    }
}

$("food-form").onsubmit = async event => {
    event.preventDefault();

    if (busy) return;

    const name = $("food-name").value.trim();
    const cal = Number($("calories").value);
    const pro = Number($("protein").value);
    const date = $("date").value;

    if (
        !name ||
        name.length > 150 ||
        !date ||
        !validNumber(cal, 100000) ||
        !validNumber(pro, 10000)
    ) {
        message("Please enter valid food details.");
        return;
    }

    const currentEdit = editingId;

    await updateJournal(next => {
        const item = {
            id: currentEdit ?? crypto.randomUUID(),
            date,
            name,
            cal,
            pro
        };

        if (currentEdit !== null) {
            const index = next.items.findIndex(
                entry => entry.id === currentEdit
            );

            if (index === -1) {
                throw new Error(
                    "This entry no longer exists."
                );
            }

            next.items[index] = item;

        } else {
            next.items.push(item);
        }

    }, currentEdit !== null
        ? "Food entry updated."
        : "Food successfully logged.");
};

$("goal-form").onsubmit = async event => {
    event.preventDefault();

    const cal = Number($("goal-calories").value);
    const pro = Number($("goal-protein").value);

    if (
        !validNumber(cal, 100000) ||
        !validNumber(pro, 10000)
    ) {
        message("Please enter valid nutrition goals.");
        return;
    }

    await updateJournal(next => {
        next.goals = { cal, pro };
    }, "Nutrition goals saved.");
};

$("cancel-edit").onclick = resetForm;

$("date").onchange = () => {
    resetForm();
    render();
};

async function initialize() {
    setBusy(true);

    try {
        const session = await requireAccess();

        if (!session) return;

        journal = await loadJournal();

        $("account-email").textContent =
            session.user.email ?? "";

        $("date").value = localDate();

        render();

        $("dashboard").hidden = false;

        message("");

    } catch (error) {
        $("dashboard").hidden = true;

        message(
            error.message || "Unable to load dashboard.",
            false
        );

    } finally {
        setBusy(false);
    }
}

// Recheck authorization when returning to the page.
window.addEventListener("focus", async () => {
    if (busy) return;

    try {
        await requireAccess();

    } catch {
        $("dashboard").hidden = true;

        message(
            "Unable to verify session. Refresh to retry.",
            false
        );
    }
});

initialize();
