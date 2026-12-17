"""Une installation neuve ne crée que des noms Sesterix ; une installation venue d'OmniBank garde les siens."""
from app import app_paths


def test_new_install_gets_sesterix_folder(tmp_path):
    assert app_paths.app_dir(str(tmp_path)) == str(tmp_path / "Sesterix")


def test_install_coming_from_omnibank_keeps_its_folder(tmp_path):
    (tmp_path / "OmniBank").mkdir()
    assert app_paths.app_dir(str(tmp_path)) == str(tmp_path / "OmniBank")


def test_old_folder_wins_even_if_a_sesterix_folder_appeared(tmp_path):
    """Un dossier Sesterix vide créé par erreur ne doit jamais cacher les données d'avant."""
    (tmp_path / "OmniBank").mkdir()
    (tmp_path / "Sesterix").mkdir()
    assert app_paths.app_dir(str(tmp_path)) == str(tmp_path / "OmniBank")


def test_database_name(tmp_path):
    assert app_paths.default_db_file(str(tmp_path)) == "sesterix.db"
    (tmp_path / "omnibank.db").write_bytes(b"x")
    assert app_paths.default_db_file(str(tmp_path)) == "omnibank.db"


def test_backup_member_accepts_both_names():
    assert app_paths.db_member(["sesterix.db", "uploads/a.pdf"]) == "sesterix.db"
    assert app_paths.db_member(["omnibank.db"]) == "omnibank.db"
    assert app_paths.db_member(["uploads/a.pdf"]) is None


def test_environment_variables(monkeypatch):
    monkeypatch.delenv("SESTERIX_ALLOWED_HOSTS", raising=False)
    monkeypatch.delenv("OMNIBANK_ALLOWED_HOSTS", raising=False)
    assert app_paths.env("ALLOWED_HOSTS", "") == ""
    monkeypatch.setenv("OMNIBANK_ALLOWED_HOSTS", "old.example")
    assert app_paths.env("ALLOWED_HOSTS") == "old.example"
    monkeypatch.setenv("SESTERIX_ALLOWED_HOSTS", "new.example")
    assert app_paths.env("ALLOWED_HOSTS") == "new.example"


def test_fresh_profiles_file_uses_the_new_database_name(tmp_path, monkeypatch):
    from app import profile_manager
    monkeypatch.setattr(profile_manager, "DATA_DIR", str(tmp_path))
    monkeypatch.setattr(profile_manager, "PROFILES_FILE", str(tmp_path / "profiles.json"))
    monkeypatch.setattr(profile_manager, "PROFILES_DIR", str(tmp_path / "profiles"))
    data = profile_manager.ensure_profiles_initialized()
    assert data["profiles"][0]["db_path"] == "sesterix.db"


def test_profiles_file_created_beside_an_old_database_keeps_it(tmp_path, monkeypatch):
    """Très vieille installation : omnibank.db sans profiles.json. Elle doit retrouver sa base."""
    from app import profile_manager
    (tmp_path / "omnibank.db").write_bytes(b"x")
    monkeypatch.setattr(profile_manager, "DATA_DIR", str(tmp_path))
    monkeypatch.setattr(profile_manager, "PROFILES_FILE", str(tmp_path / "profiles.json"))
    monkeypatch.setattr(profile_manager, "PROFILES_DIR", str(tmp_path / "profiles"))
    data = profile_manager.ensure_profiles_initialized()
    assert data["profiles"][0]["db_path"] == "omnibank.db"


def test_new_profile_gets_the_new_database_name(tmp_path, monkeypatch):
    from app import profile_manager
    monkeypatch.setattr(profile_manager, "DATA_DIR", str(tmp_path))
    monkeypatch.setattr(profile_manager, "PROFILES_FILE", str(tmp_path / "profiles.json"))
    monkeypatch.setattr(profile_manager, "PROFILES_DIR", str(tmp_path / "profiles"))
    import app.database
    import app.init_data
    monkeypatch.setattr(app.database, "get_engine", lambda *a, **k: None)
    monkeypatch.setattr(app.init_data, "init_db", lambda *a, **k: None)
    profile = profile_manager.create_profile("Essai")
    assert profile["db_path"].endswith("/sesterix.db")


def _enable_shared_mode(tmp_path, monkeypatch, db_name):
    from app.routers import shared_mode
    from app.services import license_service
    source = tmp_path / "Roaming"
    source.mkdir()
    (source / db_name).write_text("base")
    target = tmp_path / "Partage"
    monkeypatch.setattr(license_service, "is_license_active", lambda db: True)
    monkeypatch.setattr(shared_mode, "_current_data_dir", lambda: str(source))
    monkeypatch.setattr(shared_mode, "_programdata_dir", lambda: str(tmp_path / "ProgramData"))
    monkeypatch.setattr(shared_mode, "_try_set_permissions", lambda path: None)
    shared_mode.enable_shared_mode(shared_mode.SharedModeRequest(mode="custom", custom_path=str(target)), db=None)
    return target


def test_shared_mode_copies_the_new_database(tmp_path, monkeypatch):
    target = _enable_shared_mode(tmp_path, monkeypatch, "sesterix.db")
    assert (target / "sesterix.db").read_text() == "base"
    assert not (target / "omnibank.db").exists()


def test_shared_mode_copies_an_old_database_under_its_name(tmp_path, monkeypatch):
    target = _enable_shared_mode(tmp_path, monkeypatch, "omnibank.db")
    assert (target / "omnibank.db").read_text() == "base"
    assert not (target / "sesterix.db").exists()
