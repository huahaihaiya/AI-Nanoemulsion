"""Run inference from the released model predictions."""

from itertools import combinations
from math import comb, expm1, fsum, log1p
from pathlib import Path

from .catalog import Catalog, DATA_SCOPE, FORMULATION_COLUMNS, RESPONSES, ROOT


class PredictionEngine:
    def __init__(self, root: Path = ROOT):
        self.catalog = Catalog(root)

    def predict_keys(self, keys):
        return [
            {
                "formulation": self.catalog.formulation(key),
                "predictions": dict(zip(RESPONSES, self.catalog.estimates[key])),
                "data_scope": DATA_SCOPE,
            }
            for key in keys
        ]

    def predict(self, payload):
        key = self.catalog.normalize(payload)
        if key not in self.catalog.estimates:
            return {
                "excluded": True,
                "formulation": self.catalog.formulation(key),
                "message": "This combination is unavailable in the public prediction grid.",
            }
        result = self.predict_keys([key])[0]
        result["size_explanation"] = self.explain_size(key)
        result["excluded"] = False
        return result

    def explain_size(self, key):
        """Conditional Shapley attribution using the released grid as the background."""
        n = len(FORMULATION_COLUMNS)
        rows = [(row, log1p(values[0])) for row, values in self.catalog.estimates.items()]
        means = {}
        for mask in range(1 << n):
            columns = [i for i in range(n) if mask & (1 << i)]
            matching = [value for row, value in rows if all(row[i] == key[i] for i in columns)]
            means[mask] = fsum(matching) / len(matching)

        features = []
        for i, name in enumerate(FORMULATION_COLUMNS):
            other = [j for j in range(n) if j != i]
            effects = []
            for size in range(n):
                weight = 1 / (n * comb(n - 1, size))
                for subset in combinations(other, size):
                    mask = sum(1 << j for j in subset)
                    effects.append(weight * (means[mask | (1 << i)] - means[mask]))
            features.append({"name": name, "value": key[i], "contribution_log": fsum(effects)})

        return {
            "method": "Conditional Shapley attribution over the released predictions",
            "baseline_log": means[0],
            "predicted_log": means[(1 << n) - 1],
            "baseline_nm": expm1(means[0]),
            "predicted_nm": self.catalog.estimates[key][0],
            "features": features,
        }
