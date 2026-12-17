from datetime import date

import pytest

from app.services.report_metadata_extraction import extract_collection_date


@pytest.mark.parametrize(
    "text",
    [
        "Sample Collected On : 21/Jan/2026 08:47AM",
        "Collected On: 21-Jan-2026",
        "Sample Collection: 21 Jan 2026",
    ],
)
def test_extracts_collection_date(text: str) -> None:
    assert extract_collection_date(text) == date(2026, 1, 21)
