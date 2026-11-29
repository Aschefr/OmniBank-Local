"""Un Ollama éteint ou injoignable est un cas normal (l'IA est facultative) : la liste des modèles le dit, sans
erreur 500 du serveur. Avant, chaque ouverture de Budgets ou de la Configuration laissait une erreur dans la console
et dans le rapport de diagnostic."""
import asyncio

import httpx

from app.routers import config as config_router


class _Db:
    """Aucune adresse enregistrée : seule l'adresse passée en paramètre compte."""
    def query(self, *a, **k):
        return self

    def filter(self, *a, **k):
        return self

    def first(self):
        return None


def _models(url, monkeypatch=None, handler=None):
    if handler is not None:
        transport = httpx.MockTransport(handler)
        real = httpx.AsyncClient
        monkeypatch.setattr(config_router.httpx, "AsyncClient", lambda *a, **k: real(transport=transport))
    return asyncio.run(config_router.get_ollama_models(url=url, db=_Db()))


def test_an_unreachable_ollama_is_an_answer_not_an_error():
    res = _models("http://127.0.0.1:9")
    assert res["reachable"] is False and res["models"] == [] and res["error"]


def test_no_address_configured():
    res = _models(None)
    assert res["reachable"] is False and res["models"] == []


def test_a_running_ollama_lists_its_models(monkeypatch):
    res = _models("http://ollama.test:11434", monkeypatch,
                  lambda request: httpx.Response(200, json={"models": [{"name": "modele-test:4b", "size": 1}]}))
    assert res["reachable"] is True and res["models"][0]["name"] == "modele-test:4b"


def test_a_server_that_is_not_ollama(monkeypatch):
    res = _models("http://ollama.test:11434", monkeypatch, lambda request: httpx.Response(404))
    assert res["reachable"] is False and "404" in res["error"]
