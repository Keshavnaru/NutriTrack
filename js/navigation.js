
/* NutriTrack — Shared Navigation */

const pages = [
    {
        label: "Today",
        href: "dashboard.html",
        icon: "home"
    },
    {
        label: "Insights",
        href: "analytics.html",
        icon: "chart"
    },
    {
        label: "Log food",
        href: "dashboard.html#log-food",
        icon: "plus"
    },
    {
        label: "Data",
        href: "data.html",
        icon: "database"
    },
    {
        label: "Settings",
        href: "settings.html",
        icon: "settings"
    }
];

const icons = {
    home: [
        "M3 10 12 3l9 7",
        "M5 9v12h14V9",
        "M9 21v-8h6v8"
    ],
    chart: [
        "M3 3v18h18",
        "M7 16v-4",
        "M12 16V8",
        "M17 16V5"
    ],
    plus: [
        "M12 5v14",
        "M5 12h14"
    ],
    database: [
        "M3 6c0-4 18-4 18 0s-18 4-18 0",
        "M3 6v12c0 4 18 4 18 0V6",
        "M3 12c0 4 18 4 18 0"
    ],
    settings: [
        "M4 6h16",
        "M4 12h16",
        "M4 18h16",
        "M8 3v6",
        "M16 9v6",
        "M10 15v6"
    ]
};

function createIcon(name) {
    const namespace =
        "http://www.w3.org/2000/svg";

    const svg = document.createElementNS(
        namespace,
        "svg"
    );

    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    for (const shape of icons[name]) {
        const path = document.createElementNS(
            namespace,
            "path"
        );

        path.setAttribute("d", shape);

        svg.append(path);
    }

    return svg;
}

function initializeNavigation() {
    const currentPage =
        window.location.pathname.split("/").pop();

    const supportedPages = [
        "dashboard.html",
        "analytics.html",
        "settings.html",
        "data.html",
        "restore.html"
    ];

    if (!supportedPages.includes(currentPage)) {
        return;
    }

    const activePage =
        currentPage === "restore.html"
            ? "data.html"
            : currentPage;

    const main = document.querySelector("main");

    if (!main) return;

    document.querySelectorAll(
        ".bottom-nav, .nt-navigation"
    ).forEach(element => element.remove());

    const navigation =
        document.createElement("nav");

    navigation.className = "nt-navigation";

    navigation.setAttribute(
        "aria-label",
        "Main navigation"
    );

    for (const page of pages) {
        const link = document.createElement("a");

        link.href = page.href;

        if (page.href === activePage) {
            link.setAttribute(
                "aria-current",
                currentPage === "restore.html"
                    ? "location"
                    : "page"
            );

            link.style.color = "var(--accent)";
        }

        const iconContainer =
            document.createElement("span");

        iconContainer.className = "nt-nav-icon";

        iconContainer.append(
            createIcon(page.icon)
        );

        if (page.icon === "plus") {
            link.classList.add("nt-nav-add");
        }

        const label =
            document.createElement("span");

        label.textContent = page.label;

        link.append(iconContainer, label);

        navigation.append(link);
    }

    main.classList.add("nt-navigation-space");

    main.append(navigation);
}

initializeNavigation();
