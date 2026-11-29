from flask import Blueprint, jsonify
from sqlalchemy import select

from app.models.organization import Organization
from app.schemas.organization_schema import VerifiedOrganizationSchema
from app.utils.decorators import role_required
from app.utils.pagination import paginate

bp = Blueprint("organizations", __name__, url_prefix="/api/organizations")


@bp.get("/verified")
@role_required("beneficiary")
def list_verified_organizations():
    """Verified agencies that have an owner, so a submission shows in that agency portal."""
    stmt = (
        select(Organization)
        .where(
            Organization.verification_status == "verified",
            Organization.owner_id.is_not(None),
        )
        .order_by(Organization.name.asc())
    )
    return jsonify(paginate(stmt, VerifiedOrganizationSchema()))
