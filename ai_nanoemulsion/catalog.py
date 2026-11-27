"""Public input choices and estimates for a fixed formulation grid."""

import json
import math
from itertools import product
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MATERIAL_COLUMNS = ("Oil_Phase", "Surfactant", "Cosurfactant")
FACTOR_COLUMNS = ("Km", "Smix", "Time_min")
FORMULATION_COLUMNS = MATERIAL_COLUMNS + FACTOR_COLUMNS
RESPONSES = ("Droplet_Size_nm", "PDI", "Zeta_mV")
DATA_SCOPE = "Model estimates for the supported formulation grid."


class Catalog:
    def __init__(self, root: Path = ROOT):
        path = root / "data" / "public_predictions.json"
        snapshot = json.loads(path.read_text(encoding="utf-8"))
        if snapshot["version"] != 1:
            raise ValueError("Unsupported prediction snapshot version.")
        self.materials = {name: tuple(snapshot["inputs"][name]) for name in MATERIAL_COLUMNS}
        self.levels = {name: tuple(snapshot["inputs"][name]) for name in FACTOR_COLUMNS}
        keys = list(product(*self.materials.values(), *self.levels.values()))
        rows = snapshot["estimates"]
        if len(keys) != len(rows):
            raise ValueError("Prediction snapshot does not match the input grid.")
        self.estimates = {}
        for key, row in zip(keys, rows):
            if row is None:
                continue
            if len(row) != len(RESPONSES) or not all(math.isfinite(value) for value in row):
                raise ValueError("Invalid prediction in the release snapshot.")
            self.estimates[key] = tuple(row)
        self.allowed_keys = tuple(self.estimates)

    def normalize_field(self, name, raw):
        if name in self.materials:
            if raw not in self.materials[name]:
                raise ValueError(f"Choose a catalog value for {name}.")
            return raw
        if isinstance(raw, bool):
            raise ValueError(f"Choose a valid {name} level.")
        try:
            value = float(raw)
        except (TypeError, ValueError, OverflowError):
            raise ValueError(f"Choose a valid {name} level.") from None
        if value not in self.levels[name]:
            raise ValueError(f"{name} must be one of {list(self.levels[name])}.")
        return int(value) if name != "Smix" else value

    def normalize(self, payload):
        if not isinstance(payload, dict):
            raise ValueError("A formulation object is required.")
        return tuple(self.normalize_field(name, payload.get(name)) for name in FORMULATION_COLUMNS)

    @staticmethod
    def formulation(key):
        return dict(zip(FORMULATION_COLUMNS, key))

    def public_data(self):
        return {
            "name": "AI-Nanoemulsion",
            "materials": self.materials,
            "levels": self.levels,
            "design_count": len(self.allowed_keys),
            "response_units": {"Droplet_Size_nm": "nm", "PDI": "", "Zeta_mV": "mV"},
            "display_ranges": {"Droplet_Size_nm": [0, 100], "PDI": [0, 0.5], "Zeta_mV": [-30, 0]},
            "data_scope": DATA_SCOPE,
        }
