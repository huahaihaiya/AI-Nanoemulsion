# AI-Nanoemulsion

AI-Nanoemulsion is a local screening platform for a fixed set of nanoemulsion inputs. The estimates are rounded to 0.01 nm, 0.001 PDI, and 0.01 mV.

## Run locally

From the folder containing this README, use Python 3.12 to create an environment and install Flask.

**Windows PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m ai_nanoemulsion.web --host 127.0.0.1 --port 8000
```

**macOS and Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m ai_nanoemulsion.web --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000`. The server binds to the local machine. All screening features work without an API key or an internet connection after installation.

## Use the platform

- **Forward Prediction** returns three model estimates for the chosen formulation. The contribution plot uses conditional Shapley values over the released grid. The chart describes how inputs contribute to the estimate in this grid. The displayed ranges are fixed visual scales.
- **Inverse Formulation Design** screens the supported combinations against optional limits and fixed inputs. The ranking gives priority to feasible candidates, then compares droplet size, PDI and absolute zeta potential. You can download the result as JSON.
- **Natural Language Assistant** handles explicit numerical screening requests in English, such as `Find formulations with size below 40 nm and PDI below 0.20.` General questions require optional GLM access.

## Optional GLM setup

Set `AI_NANOEMULSION_GLM_API_KEY` in the environment of the server process before starting it. Use your own key. Set `AI_NANOEMULSION_GLM_MODEL` to override the default model if needed. `.env.example` lists the variable names. The server reads the environment directly.

When GLM is enabled, general questions are sent to the GLM provider. Numerical screening requests are processed locally.

## Prediction scope

Treat the outputs as model estimates and verify any proposed formulation experimentally.
