# Thesis–Company Matching Algorithm

## Setup

```bash
cd algorithm
python3 -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

## Files

- **algorithm.ipynb** – Jupyter notebook with the full algorithm
- **scoring.py** – Standalone script for backend (reads JSON from stdin, outputs scores)
- **AI_thesis_prompt.txt** – Prompt for converting thesis to CSV via OpenAI
- **requirements.txt** – pandas, numpy, scikit-learn
