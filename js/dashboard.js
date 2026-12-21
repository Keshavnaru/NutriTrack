
import { getSession } from "./auth.js";
import { isApproved } from "./devices.js";
import { loadJournal, saveJournal } from "./database.js";

const $ = id => document.getElementById(id);

let journal = {
    items: [],
    goals: { cal: 0, pro: 0 }
};

let editingId = null;
let busy = false;

function localDate() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1)
        .padStart(2, "0");
    const day = String(now.getDate())
        .padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function message(text) {
    $("status").textContent = text;
}

function setBusy(value) {
    busy = value;

    document.querySelectorAll(
        "#dashboard button, #dashboard input"
    ).forEach(element => {
        element.disabled = value;
    });
}

function round(value) {
    return Math.round(value * 10) / 10;
}

function resetForm() {
    editingId = null;
    $("food-form").reset();
    $("form-title").textContent = "Log your food";
    $("save-food").textContent = "Add food";
    $("cancel-edit").hidden = true;
}

function render() {
    const date = $("date").value;

    const items = journal.items.filter(
        item => item.date === date
    );

    const calories = items.reduce(
        (sum, item) => sum + Number(item.cal), 0
    );

    const protein = items.reduce(
        (sum, item) => sum + Number(item.pro), 0
    );

    $("calorie-total").textContent = round(calories);
    $("protein-total").textContent = round(protein) + " g";

    $("calorie-goal").textContent = journal.goals.cal
        ? `Goal: ${journal.goals.cal} kcal`
        : "No goal set";

    $("protein-goal").textContent = journal.goals.pro
        ? `Goal: ${journal.goals.pro} g`
        : "No goal set";

    $("calorie-progress").value = journal.goals.cal
        ? Math.min(calories / journal.goals.cal * 100, 100)
        : 0;

    $("protein-progress").value = journal.goals.pro
        ? Math.min(protein / journal.goals.pro * 100, 100)
        : 0;

    $("goal-calories").value = journal.goals.cal;
    $("goal-protein").value = journal.goals.pro;

    const container = $("food-list");

    container.replaceChildren();

    if (!items.length) {
        container.textContent = "No food logged for this day.";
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
            `${item.cal} kcal | ${item.pro} g protein`;

        const actions = document.createElement("div");
        actions.className = "food-actions";

        const edit = document.createElement("button");
        edit.textContent = "Edit";
        edit.disabled = busy;

        edit.onclick = () => {
            editingId = item.id;

            $("food-name").value = item.name;
            $("calories").value = item.cal;
            $("protein").value = item.pro;

            $("form-title").textContent = "Edit food";
            $("save-food").textContent = "Save changes";
            $("cancel-edit").hidden = false;

            $("food-form").scrollIntoView({
                behavior: "smooth"
            });
        };

        const remove = document.createElement("button");
        remove.textContent = "Delete";
        remove.className = "delete-button";
        remove.disabled = busy;

        remove.onclick = async () => {
            if (!confirm("Delete this food entry?")) {
                return;
            }

            await updateJournal(next => {
                next.items = next.items.filter(
                    entry => entry.id !== item.id
                );
            });
        };

        actions.append(edit, remove);
        card.append(name, details, actions);
        container.append(card);
    }
}

async function updateJournal(change) {
    if (busy) return;

    setBusy(true);
    message("Saving to cloud...");

    try {
        const latest = await loadJournal();
        const next = structuredClone(latest);

        change(next);

        await saveJournal(next);

        journal = next;

        resetForm();
        render();

        message("Saved successfully to cloud.");
        return true;

    } catch (error) {
        message("Unable to save: " + error.message);
        return false;

    } finally {
        setBusy(false);
    }
}

$("food-form").onsubmit = async event => {
    event.preventDefault();

    const name = $("food-name").value.trim();
    const cal = Number($("calories").value);
    const pro = Number($("protein").value);

    if (
        !name ||
        !Number.isFinite(cal) ||
        !Number.isFinite(pro) ||
        cal < 0 || cal > 100000 ||
        pro < 0 || pro > 10000
    ) {
        message("Please enter valid nutrition values.");
        return;
    }

    const item = {
        id: editingId || crypto.randomUUID(),
        date: $("date").value,
        name,
        cal,
        pro
    };

    await updateJournal(next => {
        if (editingId) {
            if (!next.items.some(
                entry => entry.id === editingId
            )) {
                throw new Error(
                    "This entry no longer exists."
                );
            }

            next.items = next.items.map(entry =>
                entry.id === editingId ? item : entry
            );
        } else {
            next.items.push(item);
        }
    });
};

$("goal-form").onsubmit = async event => {
    event.preventDefault();

    const cal = Number($("goal-calories").value);
    const pro = Number($("goal-protein").value);

    if (
        !Number.isFinite(cal) ||
        !Number.isFinite(pro) ||
        cal < 0 || cal > 100000 ||
        pro < 0 || pro > 10000
    ) {
        message("Please enter valid nutrition goals.");
        return;
    }

    await updateJournal(next => {
        next.goals = { cal, pro };
    });
};

$("date").onchange = () => {
    resetForm();
    render();
};

$("cancel-edit").onclick = resetForm;

async function initialize() {
    try {
        const session = await getSession();

        if (!session || !(await isApproved())) {
            window.location.replace("login.html");
            return;
        }

        journal = await loadJournal();

        $("account-email").textContent =
            session.user.email;

        $("date").value = localDate();

        render();

        $("dashboard").hidden = false;

        message("Cloud journal connected.");

    } catch (error) {
        $("dashboard").hidden = true;
        message("Unable to connect: " + error.message);
    }
}

initialize();

