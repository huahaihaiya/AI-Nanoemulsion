"""GLM conversation and validated natural-language formulation search."""

from __future__ import annotations

import json
import os
import re
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from .catalog import MATERIAL_COLUMNS
from .optimize import DesignEngine

GLM_URL = "https://open.bigmodel.cn/api/paas/v4/chat/completions"


class AssistantError(RuntimeError):
    pass


class GLMClient:
    def __init__(self):
        self.api_key = os.environ.get("AI_NANOEMULSION_GLM_API_KEY", "").strip()
        self.model = os.environ.get("AI_NANOEMULSION_GLM_MODEL", "").strip() or "glm-4-flash-250414"

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    def complete(self, system: str, user: str, max_tokens: int = 800) -> str:
        if not self.configured:
            raise AssistantError("GLM is not configured for this local session.")
        payload = {
            "model": self.model,
            "messages": [{"role": "system", "content": system},
                         {"role": "user", "content": user}],
            "temperature": 0.1,
            "max_tokens": max_tokens,
            "stream": False,
        }
        request = Request(
            GLM_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Authorization": f"Bearer {self.api_key}",
                     "Content-Type": "application/json"},
            method="POST",
        )
        for attempt in range(2):
            try:
                with urlopen(request, timeout=25) as response:
                    data = json.load(response)
                content = data["choices"][0]["message"]["content"]
                if not isinstance(content, str) or not content.strip():
                    raise AssistantError("GLM returned an empty response.")
                return content.strip()
            except HTTPError as exc:
                if exc.code in (429, 500, 502, 503, 504) and attempt == 0:
                    time.sleep(0.7)
                    continue
                raise AssistantError(f"GLM request failed (HTTP {exc.code}).") from exc
            except (URLError, TimeoutError) as exc:
                if attempt == 0:
                    time.sleep(0.7)
                    continue
                raise AssistantError("GLM could not be reached.") from exc
            except (KeyError, IndexError, TypeError, ValueError) as exc:
                raise AssistantError("GLM returned an unexpected response.") from exc
        raise AssistantError("GLM is temporarily unavailable.")


def _number_after(pattern: str, text: str) -> float | None:
    match = re.search(pattern, text, flags=re.IGNORECASE)
    return float(match.group(1)) if match else None


def local_search_request(text: str, engine: DesignEngine) -> dict | None:
    """Conservative offline parser for explicit English numerical requests."""
    lower = text.lower()
    question_only = bool(re.match(r"\s*(how|why|explain)\b", lower))
    intent = not question_only and bool(re.search(
        r"\b(design|recommend|suggest|find|screen|optimise|optimize)\b", lower
    ))
    targets = {}
    patterns = {
        "size_max_nm": r"\b(?:(?:droplet|particle)\s+)?(?:size|diameter)\b[^\d\n]{0,38}(?:under|below|less than|at most|<=|<)\s*(\d+(?:\.\d+)?)",
        "pdi_max": r"\bpdi\b[^\d\n]{0,25}(?:under|below|less than|at most|<=|<)\s*(\d+(?:\.\d+)?)",
        "zeta_abs_min_mv": r"(?:\|?zeta\|?|zeta potential)[^\d\n]{0,35}(?:above|over|at least|>=|>)\s*(\d+(?:\.\d+)?)",
    }
    for target, pattern in patterns.items():
        value = _number_after(pattern, text)
        if value is not None:
            targets[target] = value
    if targets and not question_only:
        intent = True
    if not intent:
        return None
    fixed = {}
    for role in MATERIAL_COLUMNS:
        for material in engine.catalog.materials[role]:
            if material.lower() in lower:
                fixed[role] = material
                break
    for factor, pattern in {
        "Km": r"\bkm\s*(?:=|of|:)\s*(\d+(?:\.\d+)?)",
        "Smix": r"\bsmix\s*(?:=|of|:)\s*(\d+(?:\.\d+)?)",
        "Time_min": r"(?:acoustic resonance time|processing time|time_min)\s*(?:=|of|:)\s*(\d+(?:\.\d+)?)",
    }.items():
        value = _number_after(pattern, text)
        if value in engine.catalog.levels[factor]:
            fixed[factor] = value
    return {"targets": targets, "fixed": fixed, "limit": 5}


class AssistantService:
    def __init__(self, design: DesignEngine):
        self.design = design
        self.glm = GLMClient()

    def handle(self, message: str) -> dict:
        if not isinstance(message, str) or not message.strip():
            raise ValueError("Enter a message.")
        message = message.strip()
        if len(message) > 2000:
            raise ValueError("Message must be under 2000 characters.")
        local = local_search_request(message, self.design)
        if local is not None:
            result = self.design.search(local)
            count = len(result["candidates"])
            reply = (
                f"I screened {result['searched_count']} supported formulations and found "
                f"{count} ranked result{'s' if count != 1 else ''}. "
                "The values are model estimates for the released input grid."
            )
            if not count:
                reply = result.get("message", "No supported candidates match this request.")
            return {"mode": "search", "reply": reply, "parser": "local", "search": result}
        if not self.glm.configured:
            return {
                "mode": "unavailable",
                "reply": "GLM is not configured. Numerical formulation searches still work locally. Set AI_NANOEMULSION_GLM_API_KEY before starting the server for open-ended questions.",
            }
        system = (
            "You are the AI-Nanoemulsion research assistant. Answer in concise English. "
            "The public platform screens a fixed grid using model estimates for droplet "
            "size, PDI and signed zeta potential. For numerical requests, send the user "
            "to the Inverse Design page. Do not invent measurements or predictions."
        )
        return {"mode": "answer", "reply": self.glm.complete(system, message), "model": self.glm.model}
