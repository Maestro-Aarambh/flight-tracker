import {
    test,
    expect,
    type Page,
} from "@playwright/test";


// ==========================================
// OPEN APPLICATION
// ==========================================

async function openApplication(page: Page) {

    await page.goto("/", {
        waitUntil: "domcontentloaded",
    });

    await expect(
        page.locator("canvas")
    ).toBeVisible();

    await expect(
        page.getByText("Live snapshot", {
            exact: true,
        }).filter({ visible: true })
    ).toBeVisible({
        timeout: 30_000,
    });

}


// ==========================================
// SELECT A LIVE AIRCRAFT
// ==========================================

async function selectLiveAircraft(page: Page) {

    const queries = [
        "AFR",
        "BAW",
        "DLH",
        "UAL",
        "IGO",
    ];

    for (const query of queries) {

        const response = await page.request.get(
            "/api/flights/search",
            {
                params: { q: query },
            }
        );

        expect(response.status()).toBe(200);

        const data = await response.json();

        if (
            !Array.isArray(data.flights) ||
            data.flights.length === 0
        ) {
            continue;
        }

        const search = page.getByRole("combobox", {
            name: "Search aircraft",
        });

        await search.fill(query);

        const results = page.getByRole("option");

        await expect(
            results.first()
        ).toBeVisible();

        await results.first().click();

        const panel = page.getByRole(
            "complementary",
            {
                name: "Selected aircraft information",
            }
        );

        await expect(panel).toBeVisible();

        return panel;

    }

    throw new Error(
        "No matching live aircraft found in the current snapshot."
    );

}


// ==========================================
// TEST 1 — APPLICATION LOAD
// ==========================================

test("Application loads without uncaught page errors", async ({
    page,
}) => {

    const errors: string[] = [];

    page.on("pageerror", error => {
        errors.push(error.message);
    });

    await openApplication(page);

    await expect(
        page.getByRole("heading", {
            name: "Airspace",
            exact: true,
        }).filter({ visible: true })
    ).toBeVisible();

    await expect(
        page.getByRole("combobox", {
            name: "Search aircraft",
        })
    ).toBeVisible();

    expect(errors).toEqual([]);

});


// ==========================================
// TEST 2 — SEARCH AND SELECT
// ==========================================

test("Search selects a live aircraft", async ({
    page,
}) => {

    await openApplication(page);

    const panel =
        await selectLiveAircraft(page);

    await expect(
        panel.getByRole("heading", {
            level: 2,
        })
    ).toBeVisible();

    await expect(
        panel.getByText("Baro. altitude", {
            exact: true,
        }).filter({ visible: true })
    ).toBeVisible();

    await expect(
        panel.getByText("Ground speed", {
            exact: true,
        }).filter({ visible: true })
    ).toBeVisible();

    await expect(
        page.getByRole("listbox")
    ).toHaveCount(0);

});


// ==========================================
// TEST 3 — INFORMATION TABS
// ==========================================

test("Aircraft information tabs work", async ({
    page,
}) => {

    await openApplication(page);

    const panel =
        await selectLiveAircraft(page);

    const aircraftTab = panel.getByRole(
        "button",
        {
            name: "Aircraft",
            exact: true,
        }
    );

    await aircraftTab.click();

    await expect(aircraftTab)
        .toHaveAttribute("aria-pressed", "true");

    await expect(
        panel.getByText("ICAO24", {
            exact: true,
        })
    ).toBeVisible();


    // Technical tab

    const technicalTab = panel.getByRole(
        "button",
        {
            name: "Technical",
            exact: true,
        }
    );

    await technicalTab.click();

    await expect(technicalTab)
        .toHaveAttribute("aria-pressed", "true");

    await expect(
        panel.getByText("Last observed position", {
            exact: true,
        })
    ).toBeVisible();

    await expect(
        panel.getByText("Latitude", {
            exact: true,
        })
    ).toBeVisible();


    // Return to overview

    const overviewTab = panel.getByRole(
        "button",
        {
            name: "Overview",
            exact: true,
        }
    );

    await overviewTab.click();

    await expect(overviewTab)
        .toHaveAttribute("aria-pressed", "true");

    await expect(
        panel.getByText("Ground speed", {
            exact: true,
        }).filter({ visible: true })
    ).toBeVisible();

});


// ==========================================
// TEST 4 — FOLLOW MODE
// ==========================================

test("Aircraft follow mode can be toggled", async ({
    page,
}) => {

    await openApplication(page);

    const panel =
        await selectLiveAircraft(page);

    const followButton = panel.getByRole(
        "button",
        {
            name: "Follow aircraft",
            exact: true,
        }
    );

    await expect(followButton)
        .toHaveAttribute("aria-pressed", "false");

    await followButton.click();

    const stopButton = panel.getByRole(
        "button",
        {
            name: "Stop following aircraft",
            exact: true,
        }
    );

    await expect(stopButton)
        .toHaveAttribute("aria-pressed", "true");

    await expect(
        panel.getByText("Following aircraft", {
            exact: true,
        })
    ).toBeVisible();

    await stopButton.click();

    await expect(
        panel.getByRole("button", {
            name: "Follow aircraft",
            exact: true,
        })
    ).toHaveAttribute("aria-pressed", "false");

});


// ==========================================
// TEST 5 — CLOSE AIRCRAFT PANEL
// ==========================================

test("Selected aircraft panel can be closed", async ({
    page,
}) => {

    await openApplication(page);

    const panel =
        await selectLiveAircraft(page);

    await panel.getByRole("button", {
        name: "Close aircraft information",
        exact: true,
    }).click();

    await expect(panel).toHaveCount(0);

});


// ==========================================
// TEST 6 — SEARCH KEYBOARD NAVIGATION
// ==========================================

test("Search supports keyboard navigation", async ({
    page,
}) => {

    await openApplication(page);

    const search = page.getByRole("combobox", {
        name: "Search aircraft",
    });

    await search.fill("AFR");

    await expect(
        page.getByRole("option").first()
    ).toBeVisible();

    await search.press("ArrowDown");

    await expect(search)
        .toHaveAttribute(
            "aria-activedescendant",
            /.+/
        );

    await search.press("Enter");

    await expect(
        page.getByRole("complementary", {
            name: "Selected aircraft information",
        })
    ).toBeVisible();

});


// ==========================================
// TEST 7 — SEARCH DISMISSAL
// ==========================================

test("Search dropdown closes using Escape", async ({
    page,
}) => {

    await openApplication(page);

    const search = page.getByRole("combobox", {
        name: "Search aircraft",
    });

    await search.click();

    await expect(search)
        .toHaveAttribute("aria-expanded", "true");

    await search.press("Escape");

    await expect(search)
        .toHaveAttribute("aria-expanded", "false");

    await expect(
        page.getByRole("listbox")
    ).toHaveCount(0);

});