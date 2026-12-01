import re

CATEGORY_ALIASES = {
    "food": "food security",
    "food supplies": "food security",
    "food assistance": "food security",
    "food security": "food security",
    "education supplies": "education",
    "educational supplies": "education",
    "education": "education",
}

UNIT_ALIASES = {
    "unit": "units", "units": "units",
    "package": "packages", "packages": "packages",
    "pack": "packages", "packs": "packages",
    "kit": "kits", "kits": "kits",
    "piece": "pieces", "pieces": "pieces",
    "kg": "kg", "kilogram": "kg", "kilograms": "kg",
    "litre": "litres", "litres": "litres",
    "liter": "litres", "liters": "litres",
    "bottle": "bottles", "bottles": "bottles",
    "box": "boxes", "boxes": "boxes",
    "bag": "bags", "bags": "bags",
    "set": "sets", "sets": "sets",
}

RESOURCE_ALIASES = {
    "food package": "food packages",
    "food packages": "food packages",
    "food pack": "food packages",
    "food packs": "food packages",
    "medical kit": "medical kits",
    "medical kits": "medical kits",
    "blanket": "blankets",
    "blankets": "blankets",
    "shelter kit": "shelter kits",
    "shelter kits": "shelter kits",
    "school learning materials": "learning materials",
    "learning materials for school": "learning materials",
    "learning materials": "learning materials",
    "school learning material": "learning materials",
    "mosquito net": "mosquito nets",
    "mosquito nets": "mosquito nets",
}

COUNTABLE_UNITS = {
    "packages", "kits", "pieces", "bottles",
    "boxes", "bags", "sets"
}

COUNTABLE_RESOURCE_UNITS = {
    "food packages": "packages",
    "medical kits": "kits",
    "shelter kits": "kits",
    "blankets": "pieces",
    "mosquito nets": "pieces",
}

def normalize(value):
    return re.sub(r"\s+", " ", str(value or "").strip().lower())

def normalize_category(value):
    value = normalize(value)
    return CATEGORY_ALIASES.get(value, value)

def normalize_resource(value):
    value = normalize(value)
    return RESOURCE_ALIASES.get(value, value)

def normalize_unit(value):
    value = normalize(value)
    return UNIT_ALIASES.get(value, value)

def resources_match(requested, available):
    requested = normalize_resource(requested)
    available = normalize_resource(available)
    return bool(requested and available and requested == available)

def units_match(requested, available, resource_name=None):
    requested = normalize_unit(requested)
    available = normalize_unit(available)

    if not requested or not available:
        return False

    if requested == available:
        return True

    expected = COUNTABLE_RESOURCE_UNITS.get(normalize_resource(resource_name))
    return bool(expected and {requested, available} == {"units", expected})

def categories_match(requested, available):
    requested = normalize_category(requested)
    available = normalize_category(available)
    return bool(requested and available and requested == available)

def suggest_matches(need, resources):
    remaining = max(int(need.get("required", 0)) - int(need.get("allocated", 0)), 0)

    if remaining == 0:
        return []

    matches = []

    for resource in resources:
        available = int(resource.get("available", 0))

        if available <= 0:
            continue

        if not categories_match(need.get("category"), resource.get("category")):
            continue

        if not units_match(need.get("unit"), resource.get("unit"), need.get("resource")):
            continue

        if need.get("resource") and not resources_match(need["resource"], resource.get("name")):
            continue

        same_county = normalize(resource.get("county")) == normalize(need.get("county"))

        matches.append({
            "resourceId": resource["id"],
            "county": resource.get("county"),
            "available": available,
            "suggestedQuantity": min(remaining, available),
            "sameCounty": same_county
        })

    return sorted(matches, key=lambda item: (not item["sameCounty"], -item["suggestedQuantity"]))

def validate_allocation(need, resource, quantity):
    if type(quantity) is not int or quantity <= 0:
        raise ValueError("Quantity must be a positive integer")

    if not categories_match(need.get("category"), resource.get("category")):
        raise ValueError("Resource category does not match the request")

    if not units_match(need.get("unit"), resource.get("unit"), need.get("resource")):
        raise ValueError("Resource unit does not match the request")

    if need.get("resource") and not resources_match(need["resource"], resource.get("name")):
        raise ValueError("Inventory item does not match the requested resource")

    remaining = int(need.get("required", 0)) - int(need.get("allocated", 0))
    available = int(resource.get("available", 0))

    if quantity > remaining:
        raise ValueError("Quantity exceeds the remaining request")

    if quantity > available:
        raise ValueError("Insufficient resources available")

    return True
