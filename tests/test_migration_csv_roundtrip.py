from decimal import Decimal
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.profile_manager import create_profile, delete_profile, get_active_profile, set_active_profile


def test_csv_reimport_preserves_account_balances_and_export():
    fixture = Path(__file__).parent / "fixtures" / "migration_balances.csv"
    source = fixture.read_bytes()
    original = get_active_profile()["id"]
    with TestClient(app) as http:
        for pass_number in (1, 2):
            profile = create_profile(name=f"CSV migration {pass_number}")
            try:
                set_active_profile(profile["id"])
                response = http.post("/api/csv/import", files={"file": ("balances.csv", source, "text/csv")})
                response.raise_for_status()
                assert response.json()["imported"] == 3
                assert response.json()["skipped"] == 0
                accounts = http.get("/api/accounts/")
                accounts.raise_for_status()
                assert {a["name"]: Decimal(str(a["current_balance"])) for a in accounts.json()} == {
                    "Compte test": Decimal("1032.45"),
                    "Livret test": Decimal("200.05"),
                }
                exported = http.get("/api/csv/export")
                exported.raise_for_status()
                if pass_number == 2:
                    assert exported.content == source
                source = exported.content
            finally:
                set_active_profile(original)
                delete_profile(profile["id"])
