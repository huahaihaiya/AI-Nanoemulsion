"""Loopback-only Flask service for the three-page local interface."""

from __future__ import annotations

import argparse
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory

from .assistant import AssistantError, AssistantService
from .catalog import ROOT
from .optimize import DesignEngine
from .predictor import PredictionEngine


def create_app(root: Path = ROOT) -> Flask:
    root = Path(root)
    predictor = PredictionEngine(root)
    design = DesignEngine(predictor)
    assistant = AssistantService(design)
    web_root = root / "web"
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = 16 * 1024

    @app.after_request
    def no_store(response):
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/")
    def index():
        return send_from_directory(web_root, "index.html")

    @app.get("/assets/<path:filename>")
    def assets(filename):
        return send_from_directory(web_root, filename)

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "platform": "AI-Nanoemulsion",
                        "glm_configured": assistant.glm.configured,
                        "glm_model": assistant.glm.model if assistant.glm.configured else None})

    @app.get("/api/catalog")
    def catalog():
        return jsonify(predictor.catalog.public_data())

    @app.post("/api/predict")
    def predict():
        return jsonify(predictor.predict(request.get_json(silent=True)))

    @app.post("/api/optimize")
    def optimize():
        return jsonify(design.search(request.get_json(silent=True)))

    @app.post("/api/assistant")
    def chat():
        body = request.get_json(silent=True)
        return jsonify(assistant.handle(body.get("message") if isinstance(body, dict) else None))

    @app.errorhandler(ValueError)
    def invalid(error):
        return jsonify({"error": str(error)}), 400

    @app.errorhandler(AssistantError)
    def assistant_error(error):
        return jsonify({"error": str(error)}), 503

    @app.errorhandler(413)
    def too_large(_error):
        return jsonify({"error": "Request body is too large."}), 413

    return app


def main() -> None:
    parser = argparse.ArgumentParser(description="Run AI-Nanoemulsion locally.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", default=8000, type=int)
    args = parser.parse_args()
    if args.host not in ("127.0.0.1", "localhost", "::1"):
        parser.error("This research prototype only serves on the local machine.")
    create_app().run(host=args.host, port=args.port, debug=False)


if __name__ == "__main__":
    main()
