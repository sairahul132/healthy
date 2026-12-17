"""Unit tests for app/services/lab_extraction.py — regression coverage for
bugs found and fixed while validating against real (non-synthetic) lab
report text: comma-grouped numbers, multi-line "name / (Method: ...) /
value" layouts, duplicate name lines, one-sided reference ranges, and
multi-tier reference tables that must not be misread as a single range.
None of this uses real patient documents — every fixture below is
hand-written to reproduce a specific real-world formatting quirk.
"""

import pytest

from app.services.lab_extraction import extract_results


def _by_code(results, code):
    return next(r for r in results if r.canonical.code == code)


def test_comma_grouped_number_is_parsed_correctly():
    text = "WBC Cout     8,300  Cells/cu mm 4,000 - 10,000"
    results = extract_results(text)
    wbc = _by_code(results, "WBC")
    assert wbc.value == 8300.0
    assert wbc.reference_low == 4000.0
    assert wbc.reference_high == 10000.0


def test_name_and_value_split_across_a_method_annotation_line():
    text = "RDW (CV)\n(Method :Calculated )\n    12.6  % 11.6-14.0"
    results = extract_results(text)
    rdw = _by_code(results, "RDW")
    assert rdw.value == 12.6
    assert rdw.reference_low == 11.6
    assert rdw.reference_high == 14.0


def test_duplicate_name_line_before_method_annotation_still_resolves():
    """Some labs print a section header and the investigation name as two
    near-identical consecutive lines before the method/value — e.g.
    "Aldosterone" then "Aldosterone,Serum" then "(Method: ...)" then the
    value. The value must still be found."""
    text = "Aldosterone\nAldosterone,Serum\n(Method :CLIA )\n    29.1  ng/dL Upright: 2.52-39.2"
    results = extract_results(text)
    aldo = _by_code(results, "ALDO")
    assert aldo.value == 29.1


def test_section_header_immediately_before_column_header_is_not_a_data_row():
    text = (
        "Iron -Profile\n"
        "INVESTIGATION RESULT UNITS NORMAL RANGE\n"
        "Serum Iron\n"
        "(Method :Ferene )\n"
        "    83.2  ug/dL 59 - 158\n"
    )
    results = extract_results(text)
    iron = _by_code(results, "FE")
    assert iron.value == 83.2
    assert iron.test_name == "Serum Iron"  # not the section header


def test_one_sided_upto_range_is_recognized():
    text = "Bilirubin - Total\n(Method :Modified jendrassik )\n    1.7 *  mg/dL Upto 1.4"
    results = extract_results(text)
    bili = _by_code(results, "BILI_T")
    assert bili.value == 1.7
    assert bili.reference_low is None
    assert bili.reference_high == 1.4


def test_multi_tier_risk_table_falls_back_to_registry_default_not_wrong_tier():
    """A healthy LDL of 95 (Optimal, <100) must not be misread as LOW just
    because "Near Optimal :100-129" also appears in the reference text."""
    text = (
        "L.D.L Cholesterol\n"
        "(Method :Calculated )\n"
        "    95.2  mg/dL Optimal :<100 mg/dlNear Optimal :100-129Borderline High :130-159"
    )
    results = extract_results(text)
    ldl = _by_code(results, "LDL")
    assert ldl.value == 95.2
    assert ldl.reference_low is None
    assert ldl.reference_high == 100  # registry default, not the "Near Optimal" tier's 100-129


def test_age_bracket_table_falls_back_to_registry_default():
    text = (
        "Thyroid Stimulating Hormone (TSH)\n"
        "(Method :CLIA )\n"
        "    0.72  µIU/mL Adult21 wks -20Yrs :0.70-6.40 µIU/mL21 - 54 yrs :0.35-5.50 µIU/mL"
    )
    results = extract_results(text)
    tsh = _by_code(results, "TSH")
    assert tsh.value == 0.72
    assert (tsh.reference_low, tsh.reference_high) == (0.4, 4)  # registry default


def test_mismatched_unit_prefers_documents_own_range_over_registry_default():
    """Platelet count reported in "lakhs/cu mm" (Indian units) must not be
    compared against the registry's 10^3/µL range — that would read 2.41
    as wildly LOW against a 150-450 range meant for a different unit."""
    text = "Platelet Count     2.41  lakhs/cu mm Adults:1.50 - 4.50Childrens:1.80-4.50"
    results = extract_results(text)
    plt = _by_code(results, "PLT")
    assert plt.value == 2.41
    assert plt.unit == "lakhs/cu mm"
    assert plt.reference_low == 1.50
    assert plt.reference_high == 4.50


def test_prose_sentence_does_not_produce_a_false_result():
    """ "LDL cholesterol cannot be calculated if triglyceride is >400
    mg/dL" is an interpretation sentence, not a data row, even though it
    starts with an LDL alias and contains a number."""
    text = (
        "L.D.L Cholesterol\n"
        "(Method :Calculated )\n"
        "    95.2  mg/dL Optimal :<100 mg/dl\n"
        "Note:\n"
        "LDL cholesterol cannot be calculated if triglyceride is >400 mg/dL (Friedewald's formula)."
    )
    results = extract_results(text)
    ldl_matches = [r for r in results if r.canonical.code == "LDL"]
    assert len(ldl_matches) == 1
    assert ldl_matches[0].value == 95.2  # the real row, not 400 from the prose


def test_new_registry_entries_are_matched():
    text = (
        "RBC Count     5.4  millions/cu mm Male:4.50-5.90\n"
        "MCV     81.5  fl 76.0 - 96.0\n"
        "Serum - Sodium     138  mmol/L 135  -  155\n"
        "G.G.T     20  U/L Male : 10 - 50\n"
    )
    results = extract_results(text)
    codes = {r.canonical.code for r in results}
    assert {"RBC", "MCV", "NA", "GGT"} <= codes


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Glycosylated Haemoglobin( HbA1c )     6.3 *  % Non-Diabetic < 5.6 %", 6.3),
        (
            "HbA1c - Glycosylated Hemoglobin\nHba1c (Glycosylated Hemoglobin)\n"
            "Method: HPLC\nMachine: Tosoh G8\n5.70 % 4.2 - 5.7",
            5.7,
        ),
    ],
)
def test_digits_inside_a_word_are_not_read_as_the_result(text: str, expected: float) -> None:
    [result] = [r for r in extract_results(text) if r.canonical.code == "HBA1C"]
    assert result.value == expected
    assert result.unit == "%"


def test_prostatic_spelling_of_psa_is_recognized_past_a_machine_line() -> None:
    text = (
        "PROSTATIC SPECIFIC ANTIGEN (PSA\nTOTAL)\nMethod: CLIA\n"
        "Machine: Siemens Atellica IM1300\n0.59 ng/mL 0.01 - 4.0"
    )
    psa = _by_code(extract_results(text), "PSA")
    assert (psa.value, psa.reference_low, psa.reference_high) == (0.59, 0.01, 4.0)


def test_does_not_read_patient_age_from_next_page_header_as_a_value() -> None:
    text = """B12 deficiency
Celiac disease
Patient Name : Test Patient
Age/Gender : 31Y 0M 0D /Male

Vitamin B12
VITAMIN B12
Method: CLIA
Machine: Siemen Centaur XP
181 pg/ml 211 - 912
"""
    [result] = extract_results(text)
    assert (result.value, result.unit) == (181, "pg/ml")
    assert (result.reference_low, result.reference_high) == (211, 912)


def _one(text: str):
    [result] = extract_results(text)
    return result


def test_reads_dotted_thousands_and_full_cu_mm_unit() -> None:
    result = _one("WBC Cout     7.100  Cells/cu mm 4,000 - 10,000")
    assert (result.value, result.unit) == (7100, "Cells/cu mm")


@pytest.mark.parametrize(("sex", "expected"), [("MALE", (13.5, 17.5)), ("FEMALE", (12, 16))])
def test_picks_the_range_for_the_patients_sex(sex: str, expected: tuple[float, float]) -> None:
    result = _one(
        f"Age/Gender: 52YEARS/{sex}\nHaemoglobin     10.0\xa0 g/dl Male : 13.5 - 17.5\n"
        "Female : 12.0- 16.0"
    )
    assert (result.reference_low, result.reference_high) == expected
    assert result.unit == "g/dl"


def test_picks_the_range_for_the_patients_age() -> None:
    result = _one(
        "Age/Gender: 52YEARS/FEMALE\nTriIodothyronine Total (TT3)\n(Method :CLIA )\n"
        "    130.25  ng/dL 1 - 5 Yrs :105-269 ng/dL\n16 - 50 Yrs :70-210 ng/dL\n"
        "51 - 90 Yrs :40-181 ng/dL"
    )
    assert (result.reference_low, result.reference_high) == (40, 181)


def test_picks_the_sufficient_tier() -> None:
    result = _one(
        "Vitamin D Total 25,OH\n(Method :CLIA )\n    23.69 *  ng/ml De\ufb01ciency :<20\n"
        "Insu\ufb03ciency :20-30 \nSu\ufb03ciency :30- 100 \nToxicity:> 100"
    )
    assert (result.reference_low, result.reference_high) == (30, 100)


def test_gives_hdl_a_floor_only() -> None:
    result = _one(
        "H.D.L CHOLESTROL\n    49  mg/dL Low :<36 mg/dLOptimal :36-60Desirable Level :>60"
    )
    assert (result.reference_low, result.reference_high) == (36, None)
