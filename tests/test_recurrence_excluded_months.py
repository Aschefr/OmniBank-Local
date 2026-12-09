"""
Mois sans prélèvement : une taxe mensualisée sur dix mois n'a pas de prévision en novembre ni en décembre. Aucune
échéance n'est générée ces mois-là, cocher un mois retire ses prévisions à venir, et le décocher les fait revenir.
"""
from datetime import date

import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.models import Account, Base, RecurrenceTemplate, Transaction
from app.routers import recurrences
from app.schemas.api_schemas import RecurrenceTemplateCreate, WizardGenerateRequest
from app.services import stats_cache
from app.services.recurrence_schedule import month_excluded, normalize_frequency

TODAY = date(2026, 9, 10)


class _FrozenDate(date):
    @classmethod
    def today(cls):
        return TODAY


@pytest.fixture
def db(monkeypatch):
    monkeypatch.setattr(recurrences, "date", _FrozenDate)
    monkeypatch.setattr("app.services.recurrence_schedule.date", _FrozenDate)
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    stats_cache.invalidate()
    session.add(Account(id=1, name="Courant", type="Compte courant", initial_balance=1000.0))
    session.commit()
    yield session
    session.close()


def _tax(db, excluded=None):
    """Taxe de 60 € le 15, payée en août : la génération part de septembre."""
    tpl = RecurrenceTemplate(description="Taxe locale", amount=60.0, type="expense_fixed", category="Impots",
                             frequency="Monthly", day_of_month=15, from_account_id=1, excluded_months=excluded or [])
    db.add(tpl)
    db.flush()
    db.add(Transaction(description="Taxe locale", amount=60.0, type="expense_fixed", category="Impots",
                       date_operation=date(2026, 8, 15), reconciliation_date=date(2026, 8, 15),
                       from_account_id=1, recurrence_id=tpl.id))
    db.commit()
    return tpl


def _months(db, tpl):
    rows = db.query(Transaction).filter(Transaction.recurrence_id == tpl.id,
                                        Transaction.reconciliation_date.is_(None)).all()
    return sorted((t.date_operation.year, t.date_operation.month) for t in rows)


def test_column_round_trips_as_a_sorted_list(db):
    tpl = _tax(db, excluded=[12, 11, 12])
    db.expire_all()
    assert db.get(RecurrenceTemplate, tpl.id).excluded_months == [11, 12]
    raw = db.execute(text("SELECT excluded_months FROM recurrence_templates WHERE id = :i"), {"i": tpl.id}).scalar()
    assert raw == "11,12"


def test_no_forecast_is_generated_in_excluded_months(db):
    tpl = _tax(db, excluded=[11, 12])
    recurrences.generate_recurrences(template_id=tpl.id, db=db)
    months = _months(db, tpl)
    assert (2026, 10) in months and (2027, 1) in months
    assert (2026, 11) not in months and (2026, 12) not in months


def test_ticking_a_month_drops_its_forecasts_and_unticking_brings_them_back(db):
    tpl = _tax(db)
    recurrences.generate_recurrences(template_id=tpl.id, db=db)
    oct_tx = db.query(Transaction).filter(Transaction.recurrence_id == tpl.id,
                                          Transaction.date_operation == date(2026, 10, 15)).one()
    oct_tx.amount = 58.0  # montant ajusté à la main : il doit rester
    db.commit()

    payload = dict(description="Taxe locale", amount=60.0, type="expense_fixed", category="Impots",
                   frequency="Monthly", day_of_month=15, from_account_id=1)
    recurrences.update_template(tpl.id, RecurrenceTemplateCreate(**payload, excluded_months=[12]), db=db)
    assert (2026, 12) not in _months(db, tpl)
    assert db.get(Transaction, oct_tx.id).amount == 58.0

    recurrences.update_template(tpl.id, RecurrenceTemplateCreate(**payload, excluded_months=[]), db=db)
    recurrences.generate_recurrences(template_id=tpl.id, db=db)  # appelé par l'écran après l'enregistrement
    months = _months(db, tpl)
    assert (2026, 12) in months and len(months) == len(set(months))


def test_an_update_that_leaves_the_months_out_keeps_them(db):
    tpl = _tax(db, excluded=[12])
    payload = dict(description="Taxe locale", amount=60.0, type="expense_fixed", category="Impots",
                   frequency="Monthly", day_of_month=15, from_account_id=1)
    recurrences.update_template(tpl.id, RecurrenceTemplateCreate(**payload), db=db)
    assert db.get(RecurrenceTemplate, tpl.id).excluded_months == [12]


def test_propagation_and_the_annual_wizard_skip_excluded_months(db):
    tpl = _tax(db, excluded=[12])
    recurrences.generate_recurrences(template_id=tpl.id, db=db)
    first = db.query(Transaction).filter(Transaction.recurrence_id == tpl.id,
                                         Transaction.reconciliation_date.is_(None)).order_by(
        Transaction.date_operation).first()
    recurrences.propagate_recurrence(tpl.id, recurrences.PropagateRequest(
        transaction_id=first.id, new_amount=61.0, new_date=first.date_operation.replace(day=16)), db=db)
    assert all(m != 12 for _, m in _months(db, tpl))

    recurrences.wizard_generate(WizardGenerateRequest(target_year=2028, updates=[], new_templates=[]), db=db)
    assert (2028, 12) not in _months(db, tpl) and (2028, 11) in _months(db, tpl)


def test_months_are_validated():
    base = dict(description="x", amount=1.0, type="expense_fixed", frequency="Monthly", day_of_month=1)
    with pytest.raises(ValidationError):
        RecurrenceTemplateCreate(**base, excluded_months=list(range(1, 13)))
    with pytest.raises(ValidationError):
        RecurrenceTemplateCreate(**base, excluded_months=[13])
    assert RecurrenceTemplateCreate(**base, excluded_months=[12, 7, 7]).excluded_months == [7, 12]


def test_quarterly_and_yearly_series_ignore_excluded_months():
    yearly = RecurrenceTemplate(frequency="Yearly", excluded_months=[3])
    monthly = RecurrenceTemplate(frequency="Monthly", excluded_months=[3])
    assert not month_excluded(yearly, date(2026, 3, 1))
    assert month_excluded(monthly, date(2026, 3, 1))


def test_assistant_frequency_names_reach_the_generator(db):
    """L'assistant nommait « Semiannual » une fréquence que la génération appelle « Semi-Annually » : la récurrence
    n'avait jamais de prévision."""
    from app.services.chat.tools.write_tools import create_recurrence_template_tool, update_recurrence_template_tool
    assert normalize_frequency("Semiannual") == "Semi-Annually"
    assert normalize_frequency("Bi-weekly") == "Bi-Weekly"
    assert normalize_frequency("Semi-monthly") == "Bi-Monthly"
    res = create_recurrence_template_tool(db, amount=90.0, description="Assurance", frequency="Semiannual",
                                          category="Assurance", type="expense_fixed", day_of_month=5,
                                          force_write=True)
    assert db.get(RecurrenceTemplate, res["template_id"]).frequency == "Semi-Annually"
    update_recurrence_template_tool(db, template_id=res["template_id"], frequency="Bi-weekly", force_write=True)
    assert db.get(RecurrenceTemplate, res["template_id"]).frequency == "Bi-Weekly"


def test_simulator_counts_no_payment_in_excluded_months():
    from app.services.simulator_engine import _recurrence_amount_for_month
    tpl = RecurrenceTemplate(frequency="Monthly", amount=60.0, excluded_months=[12])
    assert _recurrence_amount_for_month(tpl, 12) is None
    assert _recurrence_amount_for_month(tpl, 11) == 60.0


def test_new_series_keeps_the_excluded_months(db):
    from app.routers.transactions import _start_new_series
    from app.services.history_service import snapshot_entity
    tpl = _tax(db, excluded=[12])
    recurrences.generate_recurrences(template_id=tpl.id, db=db)
    tx = db.query(Transaction).filter(Transaction.recurrence_id == tpl.id,
                                      Transaction.reconciliation_date.is_(None)).first()
    new_tpl, _ = _start_new_series(db, tx, snapshot_entity(tx))
    assert new_tpl.excluded_months == [12]


def test_migration_adds_the_column_and_can_run_twice():
    from app.migrations.versions.v38_recurrence_excluded_months import upgrade
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE recurrence_templates (id INTEGER PRIMARY KEY, description VARCHAR)"))
        upgrade(conn)
        upgrade(conn)
    assert "excluded_months" in {c["name"] for c in inspect(engine).get_columns("recurrence_templates")}
