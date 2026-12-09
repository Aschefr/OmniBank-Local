"""
Migration v38 : mois sans prélèvement sur les récurrences (taxe mensualisée sur dix mois, cantine fermée l'été).
"""
from sqlalchemy.engine import Connection
from app.migrations.runner import safe_add_column

VERSION = 38
DESCRIPTION = "Mois sans prélèvement sur les récurrences"


def upgrade(conn: Connection) -> None:
    safe_add_column(conn, "recurrence_templates", "excluded_months", "VARCHAR")
