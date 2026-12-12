"""
Migration v39 : date de fin des souvenirs de l'assistant (un fait temporaire n'est plus montré au modèle une fois passé).
"""
from sqlalchemy.engine import Connection
from app.migrations.runner import safe_add_column

VERSION = 39
DESCRIPTION = "Date de fin des souvenirs de l'assistant"


def upgrade(conn: Connection) -> None:
    safe_add_column(conn, "ai_facts", "valid_until", "DATE")
