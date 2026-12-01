import pytest

from app.services.matching_service import (
    suggest_matches,
    validate_allocation,
    resources_match,
    categories_match,
    units_match
)

def make_need(**kwargs):
    return {
        "resource": "Food Packages",
        "category": "Food Security",
        "county": "Turkana",
        "required": 100,
        "allocated": 0,
        "unit": "packages",
        **kwargs
    }

def make_resource(**kwargs):
    return {
        "id": 1,
        "name": "Food Packages",
        "category": "Food Security",
        "county": "Turkana",
        "available": 10000,
        "unit": "units",
        **kwargs
    }

def test_matching_resources():
    matches = suggest_matches(make_need(), [
        make_resource(id=1, county="Nairobi"),
        make_resource(id=2, county="Turkana")
    ])
    assert len(matches) == 2
    assert matches[0]["resourceId"] == 2
    assert matches[0]["sameCounty"] is True
    assert matches[0]["suggestedQuantity"] == 100

def test_matching_rejects_wrong_category():
    assert suggest_matches(make_need(), [make_resource(category="Clothing")]) == []

def test_matching_rejects_wrong_resource():
    assert suggest_matches(make_need(), [make_resource(name="Medical Kits")]) == []

def test_matching_rejects_unavailable_resources():
    assert suggest_matches(make_need(), [make_resource(available=0)]) == []

def test_matching_completed_request():
    assert suggest_matches(make_need(allocated=100), [make_resource()]) == []

def test_matching_partial_allocation():
    matches = suggest_matches(make_need(allocated=60), [make_resource()])
    assert matches[0]["suggestedQuantity"] == 40

def test_matching_limited_inventory():
    matches = suggest_matches(make_need(), [make_resource(available=20)])
    assert matches[0]["suggestedQuantity"] == 20

def test_matching_category_aliases():
    matches = suggest_matches(make_need(category="Food Supplies"), [make_resource()])
    assert len(matches) == 1

def test_matching_resource_aliases():
    assert resources_match("Food Package", "food packages")
    assert resources_match("Food Packs", "Food Packages")
    assert resources_match("Learning Materials", "Learning Materials for School")
    assert not resources_match("Food Packages", "Medical Kits")

def test_matching_category_normalization():
    assert categories_match("Food Supplies", "Food Security")
    assert categories_match("Food", "Food Security")
    assert not categories_match("Food Security", "Education")

def test_matching_unit_normalization():
    assert units_match("package", "packages")
    assert units_match("packages", "units", "Food Packages")
    assert units_match("kits", "units", "Medical Kits")
    assert not units_match("kg", "packages", "Food Packages")
    assert not units_match("litres", "units", "Drinking Water")
    assert not units_match("packages", "units", "Unknown Resource")

def test_matching_incompatible_units():
    assert suggest_matches(make_need(unit="kg"), [make_resource()]) == []

def test_valid_allocation():
    assert validate_allocation(make_need(), make_resource(), 100) is True

def test_valid_partial_allocation():
    assert validate_allocation(make_need(), make_resource(), 25) is True

def test_allocation_rejects_insufficient_stock():
    with pytest.raises(ValueError, match="Insufficient resources"):
        validate_allocation(make_need(), make_resource(available=20), 50)

def test_allocation_rejects_excess_quantity():
    with pytest.raises(ValueError, match="remaining request"):
        validate_allocation(make_need(allocated=90), make_resource(), 20)

def test_allocation_rejects_wrong_category():
    with pytest.raises(ValueError, match="category"):
        validate_allocation(make_need(), make_resource(category="Education"), 10)

def test_allocation_rejects_wrong_resource():
    with pytest.raises(ValueError, match="requested resource"):
        validate_allocation(make_need(), make_resource(name="Medical Kits", unit="packages"), 10)

def test_allocation_rejects_wrong_unit():
    with pytest.raises(ValueError, match="unit"):
        validate_allocation(make_need(unit="kg"), make_resource(), 10)

@pytest.mark.parametrize("quantity", [0, -1, 1.5, True])
def test_allocation_rejects_invalid_quantity(quantity):
    with pytest.raises(ValueError, match="positive integer"):
        validate_allocation(make_need(), make_resource(), quantity)

def test_education_resource_matching():
    need = make_need(resource="Learning Materials", category="Education", unit="units")
    resource = make_resource(name="Learning Materials for School", category="Education", unit="units")
    matches = suggest_matches(need, [resource])
    assert len(matches) == 1
    assert matches[0]["suggestedQuantity"] == 100
