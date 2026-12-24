
import { getSession } from "./auth.js";
import { isApproved } from "./devices.js";
import { loadJournal } from "./database.js";

const $ = id => document.getElementById(id);

const SVG_NS = "http://www.w3.org/2000/svg";

let journal = {
    items: [],
    goals: { cal: 0, pro: 0 }
};

let period = 7;
let metric = "cal";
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

function unit() {
    return metric === "cal" ? "kcal" : "g";
}

function message(text) {
    $("status").textContent = text;
}

function svgElement(name, attributes = {}, text) {
    const element = document.createElementNS(
        SVG_NS,
        name
    );

    for (const [key, value] of Object.entries(attributes)) {
        element.setAttribute(key, String(value));
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

function getDailyTotals() {
    const dates = [];
    const map = new Map();

    const today = new Date();
    today.setHours(12, 0, 0, 0);

    for (let i = period - 1; i >= 0; i--) {
        const date = new Date(today);

        date.setDate(today.getDate() - i);

        const key = localDate(date);

        const entry = {
            date: key,
            cal: 0,
            pro: 0,
            entries: 0
        };

        dates.push(entry);
        map.set(key, entry);
    }

    for (const item of journal.items) {
        const day = map.get(item.date);

        if (!day) continue;

        const cal = Number(item.cal);
        const pro = Number(item.pro);

        if (
            !Number.isFinite(cal) ||
            !Number.isFinite(pro) ||
            cal < 0 ||
            pro < 0
        ) {
            continue;
        }

        day.cal += cal;
        day.pro += pro;
        day.entries++;
    }

    return dates;
}

function shortDate(date) {
    const parsed = new Date(`${date}T12:00:00`);

    return parsed.toLocaleDateString(
        undefined,
        {
            month: "short",
            day: "numeric"
        }
    );
}

function drawChart(days, goal) {
    const chart = $("chart");

    chart.replaceChildren();

    const width = 800;
    const height = 320;

    const padding = {
        top: 20,
        right: 25,
        bottom: 40,
        left: 80
    };

    const plotWidth =
        width - padding.left - padding.right;

    const plotHeight =
        height - padding.top - padding.bottom;

    const maximum = Math.max(
        goal,
        ...days.map(day => day[metric]),
        1
    ) * 1.1;

    const x = index =>
        padding.left +
        index * plotWidth /
        Math.max(days.length - 1, 1);

    const y = value =>
        padding.top +
        plotHeight -
        value / maximum * plotHeight;

    // Horizontal grid and axis values.

    for (let i = 0; i <= 4; i++) {
        const value = maximum * i / 4;
        const position = y(value);

        chart.append(
            svgElement("line", {
                x1: padding.left,
                x2: width - padding.right,
                y1: position,
                y2: position,
                class: "chart-grid-line"
            })
        );

        chart.append(
            svgElement("text", {
                x: padding.left - 12,
                y: position + 5,
                "text-anchor": "end",
                class: "chart-axis-label"
            }, formatNumber(value))
        );
    }

    // Current daily goal.

    if (goal > 0) {
        chart.append(
            svgElement("line", {
                x1: padding.left,
                x2: width - padding.right,
                y1: y(goal),
                y2: y(goal),
                class: "chart-goal"
            })
        );
    }

    // Missing days are gaps, not zero consumption.

    let segment = [];

    function finishSegment() {
        if (segment.length > 1) {
            chart.append(
                svgElement("polyline", {
                    points: segment.join(" "),
                    class: "chart-line"
                })
            );
        }

        segment = [];
    }

    days.forEach((day, index) => {
        if (day.entries === 0) {
            finishSegment();
            return;
        }

        segment.push(
            `${x(index)},${y(day[metric])}`
        );
    });

    finishSegment();

    // Data points with accessible descriptions.

    days.forEach((day, index) => {
        if (day.entries === 0) return;

        const point = svgElement("circle", {
            cx: x(index),
            cy: y(day[metric]),
            r: period > 30 ? 2.5 : 4,
            class: "chart-point"
        });

        point.append(
            svgElement(
                "title",
                {},
                `${day.date}: ` +
                `${formatNumber(day[metric])} ${unit()}`
            )
        );

        chart.append(point);
    });

    // Date labels.

    const indices = [
        0,
        Math.floor((days.length - 1) / 2),
        days.length - 1
    ];

    for (const index of indices) {
        chart.append(
            svgElement("text", {
                x: x(index),
                y: height - 10,
                "text-anchor":
                    index === 0
                        ? "start"
                        : index === days.length - 1
                            ? "end"
                            : "middle",
                class: "chart-axis-label"
            }, shortDate(days[index].date))
        );
    }

    if (!days.some(day => day.entries > 0)) {
        chart.append(
            svgElement("text", {
                x: width / 2,
                y: height / 2,
                "text-anchor": "middle",
                class: "chart-axis-label"
            }, "No nutrition records in this period")
        );
    }

    chart.setAttribute(
        "aria-label",
        `${metric === "cal" ? "Calorie" : "Protein"} ` +
        `consumption over the last ${period} days`
    );
}

function renderTable(trackedDays) {
    const table = $("daily-table");

    table.replaceChildren();

    const recent = [...trackedDays]
        .reverse()
        .slice(0, 14);

    if (!recent.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 3;
        cell.textContent = "No records available.";

        row.append(cell);
        table.append(row);

        return;
    }

    for (const day of recent) {
        const row = document.createElement("tr");

        const values = [
            day.date,
            `${formatNumber(day.cal)} kcal`,
            `${formatNumber(day.pro)} g`
        ];

        for (const value of values) {
            const cell = document.createElement("td");

            cell.textContent = value;
            row.append(cell);
        }

        table.append(row);
    }
}

function render() {
    const days = getDailyTotals();

    const trackedDays = days.filter(
        day => day.entries > 0
    );

    const total = trackedDays.reduce(
        (sum, day) => sum + day[metric],
        0
    );

    const average = trackedDays.length
        ? total / trackedDays.length
        : 0;

    const highest = Math.max(
        0,
        ...trackedDays.map(day => day[metric])
    );

    const goal = Number(journal.goals[metric]) || 0;

    $("average").textContent =
        `${formatNumber(average)} ${unit()}`;

    $("highest").textContent =
        `${formatNumber(highest)} ${unit()}`;

    $("total").textContent =
        `${formatNumber(total)} ${unit()}`;

    $("tracked").textContent =
        `${trackedDays.length} / ${period}`;

    $("period-label").textContent =
        `${days[0].date} to ${days[days.length - 1].date}`;

    $("chart-title").textContent =
        metric === "cal"
            ? "Calorie trends"
            : "Protein trends";

    $("chart-details").textContent =
        "Untracked days appear as gaps. " +
        "Averages include tracked days only.";

    if (goal > 0 && trackedDays.length > 0) {
        // Calories: within 10% of the current target.
        // Protein: at or above the current target.

        const achieved = trackedDays.filter(day => {
            if (metric === "cal") {
                return day.cal >= goal * 0.9 &&
                    day.cal <= goal * 1.1;
            }

            return day.pro >= goal;
        }).length;

        const rate =
            achieved / trackedDays.length * 100;

        $("goal-rate").textContent =
            `${Math.round(rate)}%`;

        $("goal-progress").value = rate;

        const definition = metric === "cal"
            ? "within 10% of your calorie target"
            : "at or above your protein target";

        $("goal-details").textContent =
            `${achieved} of ${trackedDays.length} ` +
            `tracked days were ${definition}. ` +
            "Historical days are compared against " +
            "your current goal.";

    } else {
        $("goal-rate").textContent = "—";
        $("goal-progress").value = 0;

        $("goal-details").textContent =
            goal <= 0
                ? "Set a daily goal on your dashboard."
                : "Log food to calculate goal achievement.";
    }

    drawChart(days, goal);
    renderTable(trackedDays);
}

function updateControls() {
    document.querySelectorAll(
        "[data-period]"
    ).forEach(button => {
        button.setAttribute(
            "aria-pressed",
            String(Number(button.dataset.period) === period)
        );
    });

    document.querySelectorAll(
        "[data-metric]"
    ).forEach(button => {
        button.setAttribute(
            "aria-pressed",
            String(button.dataset.metric === metric)
        );
    });
}

document.querySelectorAll(
    "[data-period]"
).forEach(button => {
    button.onclick = () => {
        if (busy) return;

        period = Number(button.dataset.period);

        updateControls();
        render();
    };
});

document.querySelectorAll(
    "[data-metric]"
).forEach(button => {
    button.onclick = () => {
        if (busy) return;

        metric = button.dataset.metric;

        updateControls();
        render();
    };
});

async function refreshData() {
    if (busy) return;

    busy = true;

    $("analytics").hidden = true;

    $("refresh-data").disabled = true;

    message("Loading your nutrition analytics...");

    try {
        const session = await getSession();

        if (!session || !(await isApproved())) {
            journal = {
                items: [],
                goals: { cal: 0, pro: 0 }
            };

            $("chart").replaceChildren();
            $("daily-table").replaceChildren();

            window.location.replace("login.html");
            return;
        }

        journal = await loadJournal();

        updateControls();
        render();

        $("analytics").hidden = false;

        message("");

    } catch (error) {
        $("analytics").hidden = true;

        message(
            error.message ||
            "Unable to load analytics. Refresh to retry."
        );

    } finally {
        busy = false;
        $("refresh-data").disabled = false;
    }
}

$("refresh-data").onclick = refreshData;

window.addEventListener("focus", refreshData);

refreshData();
