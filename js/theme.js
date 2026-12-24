
/* NutriTrack 2.0 — Theme Manager */

const STORAGE_KEY = "nutritrack-theme";

export const DEFAULT_THEME = "obsidian";

export const THEMES = Object.freeze([
    {
        id: "obsidian",
        name: "Obsidian Lime",
        description: "Energetic fitness performance",
        background: "#101210",
        surface: "#1C201B",
        accent: "#C6F85A",
        mode: "dark"
    },
    {
        id: "emerald",
        name: "Emerald Luxury",
        description: "Sophisticated premium wellness",
        background: "#071C17",
        surface: "#12362B",
        accent: "#E5C78B",
        mode: "dark"
    },
    {
        id: "arctic",
        name: "Arctic Blue",
        description: "Precision and intelligent analytics",
        background: "#0B1120",
        surface: "#162238",
        accent: "#60D5FA",
        mode: "dark"
    },
    {
        id: "sage",
        name: "Organic Sage",
        description: "Natural and approachable wellness",
        background: "#F5F5EC",
        surface: "#DFE9D7",
        accent: "#315B42",
        mode: "light"
    },
    {
        id: "midnight",
        name: "Midnight Black",
        description: "Minimalist monochrome design",
        background: "#000000",
        surface: "#151515",
        accent: "#FFFFFF",
        mode: "dark"
    },
    {
        id: "white",
        name: "Pure White",
        description: "Clean and effortless simplicity",
        background: "#FFFFFF",
        surface: "#F5F5F5",
        accent: "#111111",
        mode: "light"
    },
    {
        id: "crimson",
        name: "Crimson Red",
        description: "Bold and powerful performance",
        background: "#0D0809",
        surface: "#201315",
        accent: "#FF4545",
        mode: "dark"
    }
].map(Object.freeze));

const systemPreference = window.matchMedia(
    "(prefers-color-scheme: dark)"
);

let currentPreference = DEFAULT_THEME;

function isValidTheme(theme) {
    return theme === "system" ||
        THEMES.some(item => item.id === theme);
}

export function getSavedTheme() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        return isValidTheme(saved)
            ? saved
            : DEFAULT_THEME;

    } catch {
        return currentPreference;
    }
}

export function resolveTheme(preference) {
    if (preference === "system") {
        return systemPreference.matches
            ? "midnight"
            : "white";
    }

    return isValidTheme(preference)
        ? preference
        : DEFAULT_THEME;
}

export function applyTheme(
    preference,
    save = true
) {
    if (!isValidTheme(preference)) {
        preference = DEFAULT_THEME;
    }

    currentPreference = preference;

    const resolved = resolveTheme(preference);

    document.documentElement.dataset.theme = resolved;

    const theme = THEMES.find(
        item => item.id === resolved
    );

    const meta = document.querySelector(
        'meta[name="theme-color"]'
    );

    if (meta && theme) {
        meta.content = theme.background;
    }

    let persisted = false;

    if (save) {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                preference
            );

            persisted = true;

        } catch {
            console.warn(
                "Theme preference could not be saved."
            );
        }
    }

    window.dispatchEvent(
        new CustomEvent("nutritrack-theme-change", {
            detail: {
                preference,
                resolved,
                persisted
            }
        })
    );

    return { resolved, persisted };
}

export function getCurrentTheme() {
    return currentPreference;
}

export function resetTheme() {
    return applyTheme(DEFAULT_THEME);
}

systemPreference.addEventListener("change", () => {
    if (currentPreference === "system") {
        applyTheme("system", false);
    }
});

window.addEventListener("storage", event => {
    if (
        event.key === STORAGE_KEY ||
        event.key === null
    ) {
        applyTheme(getSavedTheme(), false);
    }
});

applyTheme(getSavedTheme(), false);
