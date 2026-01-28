# CSV Processing Setup Guide

This guide will help you set up the CSV processing integration that uses Python web crawling and AI analysis.

## Prerequisites

1. **Python 3.8+** installed (check with `python3 --version`)
2. **Node.js** and npm installed (for backend/frontend)
3. **API Keys** for OpenAI and Apollo.io

## Important: Python vs Node.js Dependencies

- **Python dependencies** (for `parse_csv.py`) are installed via `pip` - see Step 1
- **Node.js dependencies** (for backend/frontend) are installed via `npm` - see Steps 4-5
- These are **separate** - you don't add Python packages to `package.json`

The Node.js backend uses built-in `child_process` to execute Python, so no special npm packages are needed.

## Step 1: Install Python Dependencies

```bash
cd in_progress
pip3 install -r requirements.txt
```

If you're using a virtual environment (recommended):
```bash
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### Install Playwright (for JavaScript rendering)

If you're using `--render-js` flag:
```bash
playwright install chromium
```

## Step 2: Set Up Environment Variables

Create a `.env` file in the project root (`/Users/anshmotiani/Desktop/Github/project-jasoc/.env`):

```env
# OpenAI API Key (required for LLM analysis and URL lookup fallback)
OPENAI_API_KEY=your_openai_api_key_here

# Apollo.io API Key (required for contact data)
APOLLO_API_KEY=your_apollo_api_key_here
```

**Note:** The script will work without these keys, but:
- Without `OPENAI_API_KEY`: LLM analysis will be skipped
- Without `APOLLO_API_KEY`: Apollo contact data will be skipped

# Brave Search API (required for URL lookup)
BRAVE_SEARCH_API_KEY=your_brave_search_api_key_here
```

**Note:** The script requires these keys:
- `BRAVE_SEARCH_API_KEY`: **Required** for URL lookup from company names
- `OPENAI_API_KEY`: Required for LLM analysis (company info extraction)
- `APOLLO_API_KEY`: Required for contact data

### Setting Up Brave Search API

1. Go to [Brave Search API](https://brave.com/search/api/)
2. Sign up for an account
3. Create an API key
4. Add `BRAVE_SEARCH_API_KEY` to your `.env` file

The Brave Search API provides independent search results and is used exclusively for finding company website URLs.

## Step 3: Test the Python Script Directly

First, test that the Python script works:

```bash
cd in_progress
python3 parse_csv.py --limit 1 --max-pages 5 --max-depth 2
```

This should process 1 company from the default CSV file.

## Step 4: Start the Backend Server

```bash
cd backend
npm install  # If you haven't already
npm run dev  # or npm start
```

The backend should start on `http://localhost:4000`

## Step 5: Start the Frontend

In a new terminal:

```bash
cd frontend
npm install  # If you haven't already
npm run dev
```

The frontend should start on `http://localhost:5173`

## Step 6: Test the Integration

1. Open `http://localhost:5173/upload` in your browser
2. Upload a CSV file. **Two formats are supported:**

   **Format 1: Company Name + URL (two columns)**
   ```
   Company Name,URL
   10X Engineering Materials,https://10xem.com/
   Apex Machine Group,https://apexmachinegroup.com/
   ```

   **Format 2: Company Name only (single column)**
   ```
   Company Name
   10X Engineering Materials
   Apex Machine Group
   ```
   When using single column, the system will automatically look up URLs using Brave Search API.

3. The system will:
   - Save the upload
   - Look up URLs (if not provided)
   - Process with Python script (crawling + AI analysis)
   - Display results

## Troubleshooting

### Python Script Not Found
- Make sure `python3` is in your PATH
- Check that the script path is correct: `in_progress/parse_csv.py`

### Missing Python Dependencies
```bash
pip3 install requests beautifulsoup4 python-dotenv openai playwright
```

### Playwright Not Working
```bash
playwright install chromium
```

### API Keys Not Working
- Check that `.env` file is in the project root
- Verify API keys are correct
- Check that `python-dotenv` is installed

### Output Files Not Found
- Check that `in_progress/temp` directory exists and is writable
- Check Python script output for errors
- Verify the script completed successfully

### Backend Can't Execute Python
- Make sure `python3` command works: `which python3`
- Check file permissions on `parse_csv.py`
- Verify the working directory is correct

## Testing the API Directly

You can test the API endpoint directly:

```bash
curl -X POST http://localhost:4000/api/process-csv \
  -H "Content-Type: application/json" \
  -d '{
    "csvContent": "Company Name,URL\n10X Engineering Materials,https://10xem.com/",
    "options": {
      "limit": 1,
      "maxPages": 5,
      "maxDepth": 2,
      "delay": 0.5,
      "renderJs": false
    }
  }'
```

## Default Processing Options

When uploading via the frontend, these defaults are used:
- `limit: 2` - Process 2 companies
- `renderJs: true` - Use Playwright for JavaScript rendering
- `maxPages: 50` - Crawl up to 50 pages per site
- `maxDepth: 4` - Maximum crawl depth of 4
- `delay: 0.01` - 0.01 second delay between requests

## File Structure

```
project-jasoc/
├── .env                          # Environment variables
├── in_progress/
│   ├── parse_csv.py             # Python processing script
│   ├── requirements.txt         # Python dependencies
│   ├── temp/                    # Temporary files (auto-created)
│   └── files/                   # Default input location
└── backend/
    └── src/
        └── utils/
            └── pythonService.js # Node.js Python integration
```

## Next Steps

Once everything is working:
1. Adjust processing options in `frontend/src/routes/Upload.jsx` if needed
2. Monitor processing time (can take several minutes per company)
3. Consider implementing async processing for better UX
4. Add error handling and retry logic as needed

