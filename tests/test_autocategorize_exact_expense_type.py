"""
Bouton « IA » du formulaire d'opération : le formulaire n'accepte que les catégories du type exact de l'opération
(une dépense variable ne prend qu'une catégorie variable). La suggestion de l'IA se choisit donc dans ce type :
une catégorie fixe ne lui est plus proposée pour une dépense ponctuelle. Données inventées.
"""
import asyncio
import json

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Category, GlobalConfig
from app.services.chat import chat_orchestrator


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(autocommit=False, autoflush=False, bind=engine)()
    session.add_all([
        GlobalConfig(key="enable_ai", value="true"),
        GlobalConfig(key="ollama_url", value="http://ollama.invalid:11434"),
        GlobalConfig(key="ollama_model", value="modele-test"),
        Category(name="Hébergeur", type="expense_fixed"),
        Category(name="Logiciels", type="expense_var"),
        Category(name="Loisirs", type="expense_var"),
        Category(name="Salaire", type="income"),
    ])
    session.commit()
    yield session
    session.close()


def _ask(db, monkeypatch, tx_type, answer):
    prompts = []

    def handler(request):
        prompts.append(json.loads(request.content)["messages"][0]["content"])
        return httpx.Response(200, json={"message": {"content": answer}})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(chat_orchestrator.httpx, "AsyncClient",
                        lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw))
    result = asyncio.run(chat_orchestrator.autocategorize_transaction(db, "Licence logiciel annuelle", 31.50, tx_type=tx_type))
    return result, prompts[0]


def test_variable_expense_is_offered_only_variable_categories(db, monkeypatch):
    result, prompt = _ask(db, monkeypatch, "expense_var", "Logiciels")
    assert result["existing_categories"] == ["Logiciels", "Loisirs"]
    assert '"Hébergeur"' not in prompt and '"Salaire"' not in prompt
    assert result["category"] == "Logiciels"


def test_fixed_expense_is_offered_only_fixed_categories(db, monkeypatch):
    result, _ = _ask(db, monkeypatch, "expense_fixed", "Hébergeur")
    assert result["existing_categories"] == ["Hébergeur"]
    assert result["category"] == "Hébergeur"


def test_income_category_still_rejected_for_an_expense(db, monkeypatch):
    result, _ = _ask(db, monkeypatch, "expense_var", "Salaire")
    assert result["category"] is None


def test_ai_switched_off_refuses_even_with_a_saved_model(db):
    """Adresse et modèle encore enregistrés, IA désactivée : rien n'est envoyé à Ollama."""
    db.query(GlobalConfig).filter(GlobalConfig.key == "enable_ai").first().value = "false"
    db.commit()
    with pytest.raises(chat_orchestrator.HTTPException) as err:
        asyncio.run(chat_orchestrator.autocategorize_transaction(db, "Licence logiciel annuelle", 31.50, tx_type="expense_var"))
    assert err.value.status_code == 400
