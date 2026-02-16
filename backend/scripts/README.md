# CSV processing scripts

This folder contains the Python CSV processing pipeline used by the backend.

## Layout

- **parse_csv.py** – Main script: crawls company sites, runs LLM and Apollo enrichment, writes JSONL/CSV.
- **requirements.txt** – Python dependencies (requests, beautifulsoup4, openai, playwright, etc.).
- **files/** – Optional default input CSVs (e.g. `Test CSV.csv`, `Output CSV template.csv`).
- **temp/** – Runtime temp/output when the backend runs the script (input CSVs and result files).
- **output/** – Default output directory when running the script standalone (without `--output-dir`).

## Virtual environment

The backend expects a Python virtual environment at **backend/venv** (one level up from this folder). Create it from the repo root:

```bash
cd backend
python3 -m venv venv
./venv/bin/pip install -r scripts/requirements.txt
```

The backend will create and install into `backend/venv` automatically if it does not exist.

## Running standalone

From the repo root, with `backend/venv` active:

```bash
cd backend/scripts
../venv/bin/python parse_csv.py --input files/Test\ CSV.csv --output-dir output --limit 2
```

Defaults (when `--input` / `--output-dir` are omitted) use `files/Test CSV.csv` and `output/` under this directory.
