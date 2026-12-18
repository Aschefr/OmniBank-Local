"""Cellules de tableur : neutraliser les formules à l'export, les rendre telles quelles à l'import.

Un libellé de banque ou d'import qui commence par = + - @ devient une formule active quand l'export CSV
est ouvert dans Excel ou LibreOffice (ex. =HYPERLINK(...) qui envoie des données ailleurs). À l'export,
ces cellules de texte reçoivent une apostrophe devant ; à l'import, l'apostrophe ajoutée ainsi est retirée,
pour qu'un export réimporté redonne exactement les mêmes libellés.
"""
_FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")


def neutralize_formula(value):
    if isinstance(value, str) and value.startswith(_FORMULA_STARTS):
        return "'" + value
    return value


def restore_formula_text(value):
    if isinstance(value, str) and len(value) > 1 and value[0] == "'" and value[1:].startswith(_FORMULA_STARTS):
        return value[1:]
    return value
