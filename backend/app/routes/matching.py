from flask import Blueprint, jsonify
from sqlalchemy import select

from app.errors import ApiError
from app.extensions import db
from app.models.assistance_request import AssistanceRequest
from app.models.inventory_item import InventoryItem
from app.models.organization import Organization
from app.schemas.matching_schema import AllocationCreateSchema
from app.services import audit_service
from app.services.matching_service import suggest_matches, validate_allocation, resources_match
from app.utils.decorators import get_current_user, role_required
from app.utils.validators import parse_body

bp = Blueprint("matching", __name__)
ALLOWED_STAGES = {"Assessed", "Published", "Pledged", "Allocated"}

def get_agency_request(request_id, user_id, lock=False):
    stmt = (
        select(AssistanceRequest)
        .join(Organization, AssistanceRequest.organization_id == Organization.id)
        .where(AssistanceRequest.id == request_id, Organization.owner_id == user_id)
    )
    if lock:
        stmt = stmt.with_for_update(of=AssistanceRequest)

    assistance_request = db.session.scalar(stmt)

    if assistance_request is None:
        raise ApiError(404, "not_found", "Assistance request not found")

    return assistance_request

def request_data(assistance_request):
    return {
        "resource": assistance_request.resource,
        "category": assistance_request.category,
        "county": assistance_request.county,
        "required": assistance_request.quantity,
        "allocated": assistance_request.allocated,
        "unit": assistance_request.unit
    }

def inventory_data(item):
    return {
        "id": item.id,
        "name": item.name,
        "category": item.category,
        "county": item.county,
        "available": max(0, item.quantity - max(item.minimum, 0)),
        "unit": item.unit
    }

@bp.get("/api/matching/<int:request_id>")
@role_required("agency")
def get_matches(request_id):
    user = get_current_user()
    assistance_request = get_agency_request(request_id, user.id)

    inventory = db.session.scalars(
        select(InventoryItem)
        .where(InventoryItem.organization_id == assistance_request.organization_id)
    ).all()

    need = request_data(assistance_request)
    resources = [inventory_data(item) for item in inventory]
    remaining = max(assistance_request.quantity - assistance_request.allocated, 0)

    matches = (
        suggest_matches(need, resources)
        if assistance_request.stage in ALLOWED_STAGES
        else []
    )

    return jsonify({
        "requestId": assistance_request.id,
        "required": assistance_request.quantity,
        "allocated": assistance_request.allocated,
        "remaining": remaining,
        "matches": matches
    }), 200

@bp.post("/api/matching/allocate")
@role_required("agency")
def allocate_resources():
    user = get_current_user()
    data = parse_body(AllocationCreateSchema())

    request_id = data["request_id"]
    resource_id = data["resource_id"]
    quantity = data["quantity"]

    assistance_request = get_agency_request(request_id, user.id, lock=True)

    if assistance_request.stage not in ALLOWED_STAGES:
        raise ApiError(
            409,
            "invalid_request_stage",
            "Request must be assessed before resources can be allocated"
        )

    inventory = db.session.scalar(
        select(InventoryItem)
        .where(
            InventoryItem.id == resource_id,
            InventoryItem.organization_id == assistance_request.organization_id
        )
        .with_for_update()
    )

    if inventory is None:
        raise ApiError(404, "not_found", "Inventory item not found")

    if not resources_match(assistance_request.resource, inventory.name):
        raise ApiError(
            400,
            "resource_mismatch",
            "Inventory item does not match the requested resource"
        )

    need = request_data(assistance_request)
    resource = inventory_data(inventory)

    try:
        validate_allocation(need, resource, quantity)
    except ValueError as error:
        raise ApiError(409, "allocation_conflict", str(error)) from error

    inventory.quantity -= quantity
    assistance_request.allocated += quantity

    remaining = max(assistance_request.quantity - assistance_request.allocated, 0)

    if remaining == 0:
        assistance_request.stage = "Allocated"

    audit_service.log_event(
        "request",
        "Resources allocated",
        (
            f"Allocated {quantity} {inventory.unit} of {inventory.name} "
            f"from inventory {inventory.id} to request {assistance_request.reference}"
        ),
        actor=user,
        entity_type="assistance_request",
        entity_id=assistance_request.id,
        commit=False
    )

    db.session.commit()

    return jsonify({
        "message": "Resources allocated successfully",
        "requestId": assistance_request.id,
        "resourceId": inventory.id,
        "allocatedQuantity": quantity,
        "totalAllocated": assistance_request.allocated,
        "remaining": remaining,
        "inventoryRemaining": inventory.quantity,
        "available": max(0, inventory.quantity - max(inventory.minimum, 0))
    }), 200
