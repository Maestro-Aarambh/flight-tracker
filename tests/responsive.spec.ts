import {
    test,
    expect,
    type Page,
} from "@playwright/test";


// ==========================================
// RESPONSIVE VIEWPORTS
// ==========================================

const viewports = [

    {
        name: "desktop",
        width: 1920,
        height: 1080,
    },

    {
        name: "laptop",
        width: 1366,
        height: 768,
    },

    {
        name: "tablet",
        width: 768,
        height: 1024,
    },

    {
        name: "iPhone-sized",
        width: 393,
        height: 852,
    },

    {
        name: "small mobile",
        width: 360,
        height: 640,
    },

];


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
// VERIFY DOCUMENT DOES NOT OVERFLOW
// ==========================================

async function expectNoDocumentOverflow(
    page: Page
) {

    const dimensions = await page.evaluate(() => ({

        viewportWidth: window.innerWidth,

        viewportHeight: window.innerHeight,

        documentWidth:
            document.documentElement.scrollWidth,

        documentHeight:
            document.documentElement.scrollHeight,

    }));

    expect(
        dimensions.documentWidth
    ).toBeLessThanOrEqual(
        dimensions.viewportWidth + 1
    );

    expect(
        dimensions.documentHeight
    ).toBeLessThanOrEqual(
        dimensions.viewportHeight + 1
    );

}


// ==========================================
// SELECT LIVE AIRCRAFT
// ==========================================

async function selectAircraft(page: Page) {

    const search = page.getByRole("combobox", {
        name: "Search aircraft",
    });

    await search.fill("AFR");

    const firstResult =
        page.getByRole("option").first();

    await expect(firstResult).toBeVisible();

    await firstResult.click();

    const panel = page.getByRole(
        "complementary",
        {
            name: "Selected aircraft information",
        }
    );

    await expect(panel).toBeVisible();

    return panel;

}


// ==========================================
// VIEWPORT REGRESSION TESTS
// ==========================================

for (const viewport of viewports) {

    test(`${viewport.name} layout fits viewport`, async ({
        page,
    }) => {

        await page.setViewportSize({

            width: viewport.width,

            height: viewport.height,

        });

        await openApplication(page);

        await expectNoDocumentOverflow(page);

        const search = page.getByRole(
            "combobox",
            {
                name: "Search aircraft",
            }
        );

        await expect(search).toBeVisible();

        const bounds =
            await search.boundingBox();

        expect(bounds).not.toBeNull();

        expect(bounds!.x)
            .toBeGreaterThanOrEqual(0);

        expect(
            bounds!.x + bounds!.width
        ).toBeLessThanOrEqual(
            viewport.width + 1
        );


        // Camera controls

        await expect(
            page.getByRole("button", {
                name: "Zoom in",
                exact: true,
            })
        ).toBeVisible();

        await expect(
            page.getByRole("button", {
                name: "Zoom out",
                exact: true,
            })
        ).toBeVisible();


        // Precision controls are desktop-only.

        const precisionControls =
            page.getByRole("button", {
                name: "Show precision controls",
                exact: true,
            });

        if (viewport.width < 640) {

            await expect(
                precisionControls
            ).toBeHidden();

        } else {

            await expect(
                precisionControls
            ).toBeVisible();

        }

    });

}


// ==========================================
// TEST — DESKTOP AIRCRAFT CARD
// ==========================================

test("Desktop aircraft information remains visible", async ({
    page,
}) => {

    await page.setViewportSize({
        width: 1920,
        height: 1080,
    });

    await openApplication(page);

    const panel =
        await selectAircraft(page);

    const bounds =
        await panel.boundingBox();

    expect(bounds).not.toBeNull();

    expect(bounds!.x)
        .toBeLessThan(40);

    expect(bounds!.width)
        .toBeGreaterThanOrEqual(350);

    expect(bounds!.width)
        .toBeLessThanOrEqual(366);

    await expect(
        panel.getByRole("button", {
            name: "Overview",
            exact: true,
        })
    ).toBeVisible();

    await expect(
        panel.getByRole("button", {
            name: "Aircraft",
            exact: true,
        })
    ).toBeVisible();

    await expect(
        panel.getByRole("button", {
            name: "Technical",
            exact: true,
        })
    ).toBeVisible();

    await expect(
        panel.getByRole("button", {
            name: "Flight details",
            exact: true,
        })
    ).toBeHidden();

    await expectNoDocumentOverflow(page);

});


// ==========================================
// TEST — MOBILE BOTTOM SHEET
// ==========================================

test("Mobile aircraft bottom sheet expands and collapses", async ({
    page,
}) => {

    await page.setViewportSize({
        width: 393,
        height: 852,
    });

    await openApplication(page);

    const panel =
        await selectAircraft(page);


    // Collapsed state

    const collapsedBounds =
        await panel.boundingBox();

    expect(collapsedBounds).not.toBeNull();

    expect(
        Math.abs(
            collapsedBounds!.width - 393
        )
    ).toBeLessThanOrEqual(2);

    expect(
        Math.abs(
            collapsedBounds!.y +
            collapsedBounds!.height -
            852
        )
    ).toBeLessThanOrEqual(2);

    const expandButton = panel.getByRole(
        "button",
        {
            name: "Flight details",
            exact: true,
        }
    );

    await expect(expandButton).toBeVisible();

    await expect(expandButton)
        .toHaveAttribute(
            "aria-expanded",
            "false"
        );

    await expect(
        panel.getByRole("button", {
            name: "Overview",
            exact: true,
        })
    ).toBeHidden();


    // Expand bottom sheet

    await expandButton.click();

    const collapseButton = panel.getByRole(
        "button",
        {
            name: "Collapse details",
            exact: true,
        }
    );

    await expect(collapseButton)
        .toBeVisible();

    await expect(collapseButton)
        .toHaveAttribute(
            "aria-expanded",
            "true"
        );

    const expandedBounds =
        await panel.boundingBox();

    expect(expandedBounds).not.toBeNull();

    expect(expandedBounds!.height)
        .toBeGreaterThan(
            collapsedBounds!.height
        );


    // Verify tabs

    await expect(
        panel.getByRole("button", {
            name: "Overview",
            exact: true,
        })
    ).toBeVisible();

    await panel.getByRole("button", {
        name: "Technical",
        exact: true,
    }).click();

    await expect(
        panel.getByText(
            "Last observed position",
            { exact: true }
        )
    ).toBeVisible();


    // Collapse again

    await collapseButton.click();

    await expect(
        panel.getByRole("button", {
            name: "Flight details",
            exact: true,
        })
    ).toBeVisible();

    await expect(
        panel.getByRole("button", {
            name: "Technical",
            exact: true,
        })
    ).toBeHidden();

    await expectNoDocumentOverflow(page);

});