"""
Migration v37 : tables pour les notifications système (abonnements Web Push et jetons mobiles).
"""
from sqlalchemy import text
from sqlalchemy.engine import Connection

VERSION = 37
DESCRIPTION = "Notifications système : abonnements Web Push et jetons mobiles"


def upgrade(conn: Connection) -> None:
    conn.execute(text(
        """
        CREATE TABLE IF NOT EXISTS push_subscriptions (
            id INTEGER PRIMARY KEY,
            endpoint VARCHAR NOT NULL UNIQUE,
            p256dh VARCHAR NOT NULL,
            auth VARCHAR NOT NULL,
            categories_json TEXT NOT NULL,
            lang VARCHAR NOT NULL DEFAULT 'fr',
            user_agent VARCHAR,
            created_at DATETIME,
            last_success_at DATETIME,
            failure_count INTEGER NOT NULL DEFAULT 0
        )
        """
    ))
    conn.execute(text(
        """
        CREATE TABLE IF NOT EXISTS notification_poll_tokens (
            id INTEGER PRIMARY KEY,
            token_hash VARCHAR NOT NULL UNIQUE,
            device_label VARCHAR,
            created_at DATETIME,
            last_used_at DATETIME
        )
        """
    ))
    conn.execute(text(
        "CREATE INDEX IF NOT EXISTS ix_notification_poll_tokens_token_hash "
        "ON notification_poll_tokens (token_hash)"
    ))
