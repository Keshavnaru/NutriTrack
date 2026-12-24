
import {
    THEMES,
    applyTheme,
    getCurrentTheme,
    resetTheme
} from "./theme.js";

const $ = id => document.getElementById(id);

function createThemeCard(theme) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "theme-option";
    button.dataset.themeId = theme.id;

    button.setAttribute(
        "aria-pressed",
        "false"
    );

    const preview = document.createElement("div");

    preview.className = "theme-preview";

    preview.style.backgroundColor =
        theme.background;

    const heading = document.createElement("div");

    heading.className = "preview-heading";
    heading.style.backgroundColor = theme.accent;

    const cards = document.createElement("div");

    cards.className = "preview-mini-grid";

    for (let i = 0; i < 2; i++) {
        const card = document.createElement("div");

        card.className = "preview-mini-card";
        card.style.backgroundColor = theme.surface;

        cards.append(card);
    }

    const action = document.createElement("div");

    action.className = "preview-action";
    action.style.backgroundColor = theme.accent;

    preview.append(heading, cards, action);

    const name = document.createElement("strong");

    name.textContent = theme.name;

    const description = document.createElement("span");

    description.className = "theme-description";

    description.textContent = theme.description;

    const mode = document.createElement("span");

    mode.className = "theme-mode";

    mode.textContent =
        theme.mode === "dark"
            ? "Dark theme"
            : "Light theme";

    button.append(
        preview,
        name,
        description,
        mode
    );

    button.onclick = () => {
        const result = applyTheme(theme.id);

        $("theme-status").textContent =
            result.persisted
                ? `${theme.name} applied and saved.`
                : `${theme.name} applied for this page only.`;
    };

    return button;
}

function updateSelection() {
    const selected = getCurrentTheme();

    document.querySelectorAll(
        ".theme-option"
    ).forEach(button => {
        const active =
            button.dataset.themeId === selected;

        button.classList.toggle(
            "selected",
            active
        );

        button.setAttribute(
            "aria-pressed",
            String(active)
        );
    });

    $("system-theme").setAttribute(
        "aria-pressed",
        String(selected === "system")
    );
}

function renderThemes() {
    const container = $("theme-grid");

    container.replaceChildren();

    for (const theme of THEMES) {
        container.append(
            createThemeCard(theme)
        );
    }

    updateSelection();
}

$("system-theme").onclick = () => {
    const result = applyTheme("system");

    $("theme-status").textContent =
        result.persisted
            ? "System appearance enabled and saved."
            : "System appearance enabled for this page.";
};

$("reset-theme").onclick = () => {
    const result = resetTheme();

    $("theme-status").textContent =
        result.persisted
            ? "Default theme restored and saved."
            : "Default theme restored for this page.";
};

window.addEventListener(
    "nutritrack-theme-change",
    updateSelection
);

renderThemes();
