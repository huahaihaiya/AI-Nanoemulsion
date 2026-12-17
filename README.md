# AI-Nanoemulsion

**An Intelligent Nanoemulsion Formulation Screening Platform Based on Machine Learning and Explainable Artificial Intelligence**


AI-Nanoemulsion is a locally deployed, browser-based research platform for nanoemulsion quality attribute prediction and intelligent formulation screening. The platform integrates machine learning, explainable artificial intelligence, inverse formulation design, and natural language interaction into a unified system.

AI-Nanoemulsion is designed to assist researchers in pharmaceutical formulation, nanomedicine, drug delivery, and colloidal systems. It provides computational decision support for material selection, formulation screening, and process optimization by simultaneously considering droplet size, polydispersity index (PDI), and zeta potential (ZP).

## 1. Research Background

Nanoemulsion quality attributes are jointly influenced by material properties, formulation composition, and preparation conditions. Conventional formulation development relies heavily on empirical knowledge and repeated experimentation, making efficient formulation screening and simultaneous optimization of multiple quality attributes challenging.

To address these limitations, a systematic experimental dataset comprising 212 valid nanoemulsion formulations was established using resonant acoustic mixing technology. Material physicochemical properties, molecular descriptors, and formulation and process parameters were integrated to develop predictive models for droplet size, PDI, and zeta potential.

Six machine learning algorithms were evaluated:

- Linear Regression (LR)
- Random Forest (RF)
- XGBoost
- LightGBM
- CatBoost
- Support Vector Regression (SVR)

The optimal predictive models achieved the following performance:

| Quality Attribute | Optimal Model | Test-set R² |
| --- | --- | ---: |
| Droplet size | Random Forest | 0.858 |
| Polydispersity index | CatBoost | 0.814 |
| Zeta potential | CatBoost | 0.851 |

SHapley Additive exPlanations (SHAP), accumulated local effects (ALE), and partial dependence plots (PDPs) were employed in the associated research to investigate key predictive features and nonlinear relationships between formulation variables and quality attributes.

Experimental validation of a platform-recommended formulation demonstrated relative prediction errors below 9% for all three quality attributes, providing preliminary evidence of the feasibility of machine learning-assisted nanoemulsion formulation development.

These performance metrics describe the research models and their evaluation datasets rather than guaranteed prediction accuracy for every formulation.

## 2. Platform Features

AI-Nanoemulsion comprises three functional modules that connect formulation performance prediction, candidate formulation screening, and natural language interaction.

| Module | Main Function |
| --- | --- |
| Forward Prediction | Predict nanoemulsion quality attributes and visualize feature contributions |
| Inverse Formulation Design | Screen and rank candidate formulations based on target quality attributes and formulation constraints |
| Natural Language Assistant | Support natural language-driven formulation screening and optional scientific consultation |

### Forward Prediction

The Forward Prediction module evaluates the physicochemical properties of predefined nanoemulsion formulations.

Users can select supported materials and specify formulation ratios and preparation conditions. The system returns estimated droplet size, PDI, and zeta potential.

A feature contribution plot is provided to help researchers understand how individual formulation variables contribute to the prediction.

### Inverse Formulation Design

The Inverse Formulation Design module supports target-driven formulation screening.

Users can specify desired quality attributes and constrain the screening space through material selection and formulation parameters. Candidate formulations are evaluated and ranked according to the implemented screening criteria.

The module provides computational support for the coordinated optimization of multiple quality attributes and helps researchers prioritize candidate formulations for experimental validation.

### Natural Language Assistant

The Natural Language Assistant provides a conversational interface for formulation screening and scientific consultation.

Users can describe numerical screening requirements in English. Supported numerical requests are processed locally, while general scientific questions can be handled through optional GLM integration.

The language model serves as an interaction interface rather than a replacement for the numerical prediction and screening functions.

## 3. Installation and Local Deployment

### System Requirements

- Python 3.12
- Flask and other dependencies listed in `requirements.txt`
- Windows, macOS, or Linux
- A modern web browser
- Internet access for initial dependency installation

### Download the Repository

Download the repository directly from GitHub or clone it using:

```bash
git clone https://github.com/huahaihaiya/AI-Nanoemulsion.git
cd AI-Nanoemulsion
```

Open a terminal in the directory containing `README.md` and `requirements.txt`.

### Windows (PowerShell)

Create a virtual environment, install the required dependencies, and launch the application:

```powershell
python -m venv .venv

.\.venv\Scripts\python.exe -m pip install -r requirements.txt

.\.venv\Scripts\python.exe -m ai_nanoemulsion.web --host 127.0.0.1 --port 8000
```

### macOS and Linux

```bash
python3 -m venv .venv

.venv/bin/python -m pip install -r requirements.txt

.venv/bin/python -m ai_nanoemulsion.web --host 127.0.0.1 --port 8000
```

Ensure that `python` or `python3` refers to Python 3.12 before creating the virtual environment.

### Access the Platform

After successfully launching the application, open the following address in your browser:

http://127.0.0.1:8000

The platform runs locally on your computer. Keep the terminal running while using the application.

All core screening functions can operate without an API key or an internet connection after installation.

To stop the application, press `Ctrl+C` in the terminal.

## 4. User Guide

### 4.1 Forward Prediction

1. Open the Forward Prediction module.
2. Select the oil, surfactant, and cosurfactant from the supported material options.
3. Specify Km, Smix, and resonant acoustic mixing time.
4. Run the prediction.
5. Review the estimated droplet size, PDI, and zeta potential.
6. Examine the feature contribution plot to identify the contributions of individual formulation variables.

The contribution plot uses conditional Shapley values calculated over the released formulation grid.

These contributions describe the behavior of the prediction system within the supported formulation space and should not be interpreted as direct evidence of causal relationships.

The displayed ranges are fixed visualization scales rather than statistical prediction intervals or applicability domain boundaries.

### 4.2 Inverse Formulation Design

1. Open the Inverse Formulation Design module.
2. Specify the desired quality attribute limits.
3. Select any materials or formulation parameters that must remain fixed.
4. Run the formulation screening process.
5. Review the ranked candidate formulations and their predicted quality attributes.
6. Download the screening results in JSON format for further analysis and experimental planning.

For example, researchers may screen candidate formulations with droplet size below 40 nm and PDI below 0.20 while retaining a selected oil phase.

The released implementation evaluates a finite set of supported formulation combinations. Ranking prioritizes candidates that satisfy the specified constraints, followed by comparisons of droplet size, PDI, and absolute zeta potential according to the implemented ranking rules.

A highly ranked candidate does not necessarily represent a global optimum outside the supported formulation space.

### 4.3 Natural Language Assistant

The Natural Language Assistant supports explicit numerical screening requests in English.

Example:

> Find formulations with size below 40 nm and PDI below 0.20.

Supported numerical screening requests are processed locally without requiring an API key.

For general scientific consultation, formulation-related questions, or broader natural language interaction, users can optionally configure GLM access.

## 5. Optional GLM Configuration

GLM integration is optional. Forward prediction, inverse formulation screening, and supported numerical screening requests remain available without external language model access.

To enable GLM-assisted general questions, configure the following environment variables before launching the application:

| Environment Variable | Description |
| --- | --- |
| `AI_NANOEMULSION_GLM_API_KEY` | Your GLM API key |
| `AI_NANOEMULSION_GLM_MODEL` | Optional model identifier used to override the default model |

The `.env.example` file provides a reference for the available environment variables.

### Windows (PowerShell)

```powershell
$env:AI_NANOEMULSION_GLM_API_KEY = "YOUR_API_KEY"

.\.venv\Scripts\python.exe -m ai_nanoemulsion.web --host 127.0.0.1 --port 8000
```

### macOS and Linux

```bash
export AI_NANOEMULSION_GLM_API_KEY="YOUR_API_KEY"

.venv/bin/python -m ai_nanoemulsion.web --host 127.0.0.1 --port 8000
```

To use a different GLM model, set `AI_NANOEMULSION_GLM_MODEL` to a model identifier supported by your provider before starting the application.

The server reads environment variables directly from the running process. Creating a `.env` file alone may not be sufficient unless its variables are loaded into the process environment.

### Privacy and Security

- Use your own API key.
- Never upload API keys to GitHub or public repositories.
- General questions are transmitted to the external GLM provider when GLM access is enabled.
- External API usage may be subject to the provider's charges and data handling policies.
- Numerical formulation screening requests continue to be processed locally.

## 6. Scope and Limitations

AI-Nanoemulsion is intended to support scientific research and data-driven formulation development.

The predictive and screening capabilities of the platform remain subject to several limitations:

- The current release is restricted to supported materials and formulation combinations.
- Predictive performance depends on the quantity, quality, and coverage of the experimental data.
- Predictions for experimentally unexplored formulation conditions should be interpreted with caution.
- Feature contribution analyses describe predictive associations rather than causal relationships.
- The released grid-based screening implementation should be distinguished from the broader machine learning and optimization methods investigated in the associated research.
- Predicted physicochemical properties do not necessarily reflect actual manufacturability, long-term stability, drug loading, release behavior, biological efficacy, or safety.
- Recommended formulations require independent experimental preparation and characterization.

The platform is intended for research decision support and is not designed for clinical use.

## 7. Troubleshooting

| Issue | Suggested Solution |
| --- | --- |
| Python command is not recognized | Install Python 3.12 and verify the Python installation. |
| Dependency installation fails | Run the installation command using the virtual environment interpreter. |
| Module import error | Ensure that the terminal is opened in the correct project directory and that all dependencies have been installed. |
| Browser cannot access the platform | Confirm that the local server is running and that the host and port are correct. |
| Port 8000 is already in use | Change the port to another available value, such as 8001. |
| No candidate meets the screening requirements | Review the target constraints and supported formulation options. |
| GLM requests fail | Verify the API key, model identifier, and network connection. Restart the application after modifying environment variables. |
