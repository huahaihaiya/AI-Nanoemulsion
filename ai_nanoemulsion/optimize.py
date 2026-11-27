"""Rank the supported formulations using the public estimates."""

from __future__ import annotations

import math

from .predictor import PredictionEngine
from .catalog import DATA_SCOPE, FORMULATION_COLUMNS, RESPONSES

TARGET_KEYS = (
    "size_min_nm", "size_max_nm", "pdi_min", "pdi_max",
    "zeta_min_mv", "zeta_max_mv", "zeta_abs_min_mv", "zeta_abs_max_mv",
)
WEIGHTS = (0.5, 0.3, 0.2)  # User priority: size, PDI, absolute zeta potential.


def _optional_number(value, label: str, allow_negative: bool = False) -> float | None:
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        raise ValueError(f"{label} must be numeric.")
    try:
        result = float(value)
    except (TypeError, ValueError, OverflowError) as exc:
        raise ValueError(f"{label} must be numeric.") from exc
    if not math.isfinite(result) or (result < 0 and not allow_negative):
        qualifier = "finite" if allow_negative else "nonnegative finite"
        raise ValueError(f"{label} must be a {qualifier} number.")
    return result


def _normalize(values, smaller_is_better=True):
    low, high = min(values), max(values)
    spread = high - low
    if spread < 1e-12:
        return [0.0] * len(values)
    if smaller_is_better:
        return [(value - low) / spread for value in values]
    return [(high - value) / spread for value in values]


def _pareto_flags(sizes, pdis, absolute_zetas):
    points = list(zip(sizes, pdis, (-value for value in absolute_zetas)))
    return [
        not any(other != point and all(a <= b for a, b in zip(other, point)) for other in points)
        for point in points
    ]


class DesignEngine:
    def __init__(self, predictor: PredictionEngine):
        self.predictor = predictor
        self.catalog = predictor.catalog

    def _fixed(self, raw: dict) -> dict:
        if raw is None:
            return {}
        if not isinstance(raw, dict):
            raise ValueError("fixed must be an object.")
        if set(raw) - set(FORMULATION_COLUMNS):
            raise ValueError("fixed contains an unknown field.")
        return {
            name: self.catalog.normalize_field(name, value)
            for name, value in raw.items()
            if value not in (None, "")
        }

    def search(self, payload: dict) -> dict:
        if not isinstance(payload, dict):
            raise ValueError("A search object is required.")
        fixed = self._fixed(payload.get("fixed", {}))
        raw_targets = payload.get("targets", {})
        if not isinstance(raw_targets, dict) or set(raw_targets) - set(TARGET_KEYS):
            raise ValueError("targets contains an unknown field.")
        targets = {name: _optional_number(raw_targets.get(name), name,
                                          allow_negative=name in ("zeta_min_mv", "zeta_max_mv"))
                   for name in TARGET_KEYS}
        for name in ("size_min_nm", "size_max_nm"):
            if targets[name] is not None and targets[name] > 1000:
                raise ValueError(f"{name} must not exceed 1000 nm.")
        for name in ("pdi_min", "pdi_max"):
            if targets[name] is not None and targets[name] > 0.5:
                raise ValueError(f"{name} must not exceed 0.5.")
        for name in ("zeta_min_mv", "zeta_max_mv"):
            if targets[name] is not None and not -30 <= targets[name] <= 0:
                raise ValueError(f"{name} must be between -30 and 0 mV.")
        for minimum, maximum in (
            ("size_min_nm", "size_max_nm"),
            ("pdi_min", "pdi_max"),
            ("zeta_min_mv", "zeta_max_mv"),
            ("zeta_abs_min_mv", "zeta_abs_max_mv"),
        ):
            if targets[minimum] is not None and targets[maximum] is not None:
                if targets[minimum] > targets[maximum]:
                    raise ValueError(f"{minimum} must not exceed {maximum}.")
        if isinstance(payload.get("limit", 8), bool):
            raise ValueError("limit must be an integer.")
        try:
            limit = int(payload.get("limit", 8))
        except (TypeError, ValueError, OverflowError) as exc:
            raise ValueError("limit must be an integer.") from exc
        if not 1 <= limit <= 20:
            raise ValueError("limit must be between 1 and 20.")
        keys = [key for key in self.catalog.allowed_keys if all(
            key[FORMULATION_COLUMNS.index(field)] == value for field, value in fixed.items()
        )]
        if not keys:
            return {"candidates": [], "message": "No allowed formulation matches the fixed conditions.",
                    "searched_count": 0, "eligible_count": 0, "feasible_count": 0,
                    "fixed": fixed, "targets": targets, "tradeoffs": []}
        predicted = self.predictor.predict_keys(keys)
        valid = [
            item for item in predicted
            if item["predictions"]["Droplet_Size_nm"] > 0
            and 0 <= item["predictions"]["PDI"] <= 1
        ]
        if not valid:
            return {"candidates": [], "message": "No valid model estimates match the fixed conditions.",
                    "searched_count": len(keys), "eligible_count": 0, "feasible_count": 0,
                    "fixed": fixed, "targets": targets, "tradeoffs": []}

        sizes, pdis, zetas = zip(*(
            tuple(item["predictions"][name] for name in RESPONSES) for item in valid
        ))
        absolute_zetas = [abs(value) for value in zetas]
        quality = [
            sum(weight * value for weight, value in zip(WEIGHTS, costs))
            for costs in zip(_normalize(sizes), _normalize(pdis),
                             _normalize(absolute_zetas, smaller_is_better=False))
        ]
        limits = (
            ("size_min_nm", sizes, True, WEIGHTS[0], 1.0),
            ("size_max_nm", sizes, False, WEIGHTS[0], 1.0),
            ("pdi_min", pdis, True, WEIGHTS[1], 0.01),
            ("pdi_max", pdis, False, WEIGHTS[1], 0.01),
            ("zeta_min_mv", zetas, True, WEIGHTS[2], 30.0),
            ("zeta_max_mv", zetas, False, WEIGHTS[2], 30.0),
            ("zeta_abs_min_mv", absolute_zetas, True, WEIGHTS[2], 1.0),
            ("zeta_abs_max_mv", absolute_zetas, False, WEIGHTS[2], 1.0),
        )
        violations = [0.0] * len(valid)
        for name, values, is_lower_bound, weight, floor in limits:
            target = targets[name]
            if target is None:
                continue
            denominator = max(target, floor)
            for index, value in enumerate(values):
                excess = target - value if is_lower_bound else value - target
                violations[index] += weight * max(0.0, excess) / denominator

        feasible = [value < 1e-12 for value in violations]
        pareto = _pareto_flags(sizes, pdis, absolute_zetas)
        for index, item in enumerate(valid):
            item["meets_targets"] = feasible[index]
            item["ranking_index"] = round(1 - quality[index], 4)
            item["target_deviation"] = round(violations[index], 4)
            item["pareto"] = pareto[index]
        order = sorted(range(len(valid)), key=lambda index: (
            not feasible[index], violations[index], quality[index],
        ))
        ranked = [valid[index] for index in order]
        tradeoffs = [item for item in ranked if item["pareto"]][:5] if not any(feasible) else []
        return {
            "candidates": ranked[:limit],
            "tradeoffs": tradeoffs,
            "searched_count": len(keys),
            "eligible_count": len(valid),
            "feasible_count": sum(feasible),
            "fixed": fixed,
            "targets": targets,
            "ranking": "Feasible targets first; then 50% droplet size, 30% PDI, 20% absolute zeta potential, normalized within the current candidate set. The index is not a probability.",
            "data_scope": DATA_SCOPE,
        }
