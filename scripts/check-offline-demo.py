"""Smoke test the self-contained training file with a network-disabled Chromium page."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

source = Path(__file__).resolve().parents[1] / "frontend/dist-demo/SchoolPay-demo.html"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("E2E_CHROME_PATH"))
    page = browser.new_page(offline=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_content(source.read_text(encoding="utf-8"))
    page.get_by_role("button", name="Pay ETB 800").click()
    assert "ETB 1,700" in page.locator("body").inner_text()
    for tab in range(3):
        page.locator("nav button").nth(tab).click()
        if tab == 1:
            page.get_by_role("checkbox").uncheck()
            assert "Review each difference" in page.locator("body").inner_text()
            page.get_by_role("checkbox").check()
            assert "Cash and deposit match" in page.locator("body").inner_text()
        if tab == 2:
            page.get_by_role("button", name="250", exact=True).click()
            assert "ETB 1,500" in page.locator("body").inner_text()
        for toggle in ("አማርኛ", "English"):
            for width in (320, 360, 390, 412, 768, 1440):
                page.set_viewport_size({"width": width, "height": 930})
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (tab, toggle, width)
            page.get_by_role("button", name=toggle).click()
    assert not errors, errors
    browser.close()
print("Passed offline payments, closing, pricing and 36 viewport checks.")
